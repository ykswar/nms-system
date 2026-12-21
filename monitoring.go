package main

import (
 "context"
 "encoding/json"
 "log"
 "net/netip"
 "os"
 "os/exec"
 "regexp"
 "strconv"
 "strings"
 "sync"
 "time"

 snmp "github.com/gosnmp/gosnmp"
)

type Monitoring struct {
 Paused bool `json:"paused"`
 Enabled bool `json:"enabled"`
 SNMP bool `json:"snmp"`
 Last int64 `json:"last"`
 History json.RawMessage `json:"history"`
}

// Exact addresses only. Importing a CSV never expands network permissions.
var targets = map[string]bool{}
var communities = map[string]string{}
func permitted(ip string) bool {return targets[ip]}

const inventoryQuery = `SELECT id,name,ip,site,vendor,tags,paused,
 COALESCE((SELECT extract(epoch from max(sampled))::bigint FROM samples WHERE device=devices.id),0),
 COALESCE((SELECT json_agg(s ORDER BY s.at DESC) FROM (
 SELECT extract(epoch from sampled)::bigint AS at, state, latency, loss, agent, uptime
 FROM samples WHERE device=devices.id AND sampled>now()-interval '1 hour'
 ORDER BY sampled DESC LIMIT 60) s),'[]'::json)
 FROM devices ORDER BY id DESC`

func startMonitoring(){
 _,err:=db.Exec(`ALTER TABLE devices ADD COLUMN IF NOT EXISTS paused boolean NOT NULL DEFAULT false;
 CREATE TABLE IF NOT EXISTS samples (
 device bigint REFERENCES devices(id) ON DELETE CASCADE,
 sampled timestamptz NOT NULL DEFAULT now(),state text NOT NULL,
 latency real,loss real,agent text NOT NULL,uptime bigint,
 PRIMARY KEY(device,sampled));
 CREATE INDEX IF NOT EXISTS samples_time ON samples(sampled)`)
 if err!=nil {log.Fatal(err)}
 for _,raw:=range strings.Split(os.Getenv("NMS_TARGETS"),","){
  if strings.TrimSpace(raw)=="" {continue}
  addr,e:=netip.ParseAddr(strings.TrimSpace(raw))
  if e!=nil || !addr.Unmap().IsGlobalUnicast() || addr.Zone()!="" {log.Fatal("Invalid NMS_TARGETS address")}
  targets[addr.Unmap().String()]=true
 }
 if raw:=os.Getenv("NMS_SNMP");raw!="" {
  if json.Unmarshal([]byte(raw),&communities)!=nil {log.Fatal("Invalid NMS_SNMP JSON")}
 }
 go func(){
  ticker:=time.NewTicker(time.Minute)
  for i:=0;;i++{
   if i%60==0 {if _,e:=db.Exec("DELETE FROM samples WHERE sampled < now()-interval '7 days'");e!=nil{log.Print("Retention failed")}}
   if len(targets)>0 {cycle(i%5==0)}
   <-ticker.C
  }
 }()
}

type job struct{id int64;ip string}
func cycle(withSNMP bool){
 rows,e:=db.Query("SELECT id,ip FROM devices WHERE NOT paused ORDER BY id")
 if e!=nil {log.Print("Polling inventory unavailable");return}
 var jobs []job
 defer rows.Close()
 for rows.Next(){
  var j job
  if rows.Scan(&j.id,&j.ip)!=nil{return}
  if permitted(j.ip){jobs=append(jobs,j)}
 }
 if rows.Err()!=nil{return}
 var wg sync.WaitGroup
 slots:=make(chan struct{},8)
 for _,j:=range jobs{
  slots<-struct{}{}
  wg.Add(1)
  go func(){
   defer func(){<-slots;wg.Done()}()
   state,ms,loss:=ping(j.ip)
   var agent string
   var uptime *int64
   if withSNMP && communities[j.ip]!="" {
    agent,uptime=readAgent(j.ip,communities[j.ip])
   }
   _,e:=db.Exec(`INSERT INTO samples(device,state,latency,loss,agent,uptime)
    SELECT id,$1,$2,$3,$4,$5 FROM devices WHERE id=$6 AND NOT paused`,state,ms,loss,agent,uptime,j.id)
   if e!=nil{log.Print("Sample write failed")}
  }()
 }
 wg.Wait()
}

var counts=regexp.MustCompile(`3 packets transmitted, ([0-3]) (?:packets )?received`)
var mean=regexp.MustCompile(`= [0-9.]+/([0-9.]+)/`)
func parsePing(raw string)(string,*float64,*float64){
 matches:=counts.FindStringSubmatch(raw)
 if len(matches)<2{return "unknown",nil,nil}
 n,_:=strconv.Atoi(matches[1])
 loss:=float64(3-n)*100/3
 if n==0{return "down",nil,&loss}
 stats:=mean.FindStringSubmatch(raw)
 if len(stats)<2{return "unknown",nil,nil}
 ms,e:=strconv.ParseFloat(stats[1],64)
 if e!=nil{return "unknown",nil,nil}
 if n<3{return "degraded",&ms,&loss}
 return "up",&ms,&loss
}
func ping(ip string)(string,*float64,*float64){
 ctx,cancel:=context.WithTimeout(context.Background(),5*time.Second)
 defer cancel()
 cmd:=exec.CommandContext(ctx,"ping","-n","-c","3","-i","0.3","-W","1",ip)
 cmd.Env=[]string{"LC_ALL=C"}
 out,e:=cmd.CombinedOutput()
 if e!=nil && (cmd.ProcessState==nil || cmd.ProcessState.ExitCode()!=1){return "unknown",nil,nil}
 return parsePing(string(out))
}
func readAgent(ip,community string)(string,*int64){
 return getUptime(ip,community,161)
}
func getUptime(ip,community string,port uint16)(string,*int64){
 client:=&snmp.GoSNMP{Target:ip,Port:port,Community:community,Version:snmp.Version2c,Timeout:2*time.Second,Retries:0}
 if client.Connect()!=nil{return "error",nil}
 defer client.Conn.Close()
 packet,e:=client.Get([]string{".1.3.6.1.2.1.1.3.0"})
 if e!=nil || packet==nil || packet.Error!=snmp.NoError || len(packet.Variables)!=1 {return "error",nil}
 v:=packet.Variables[0]
 if v.Type!=snmp.TimeTicks{return "error",nil}
 seconds:=snmp.ToBigInt(v.Value).Int64()/100
 return "ok",&seconds
}
