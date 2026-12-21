package main

import (
 "crypto/rand"
 "crypto/sha256"
 "crypto/subtle"
 "database/sql"
 "embed"
 "encoding/csv"
 "encoding/json"
 "fmt"
 "io"
 "io/fs"
 "log"
 "net"
 "net/http"
 "net/netip"
 "os"
 "strings"
 "sync"
 "time"
 "unicode"
 _ "github.com/lib/pq"
)

//go:embed dist
var files embed.FS
var db *sql.DB
var mu sync.Mutex
type session struct { Role string; Until time.Time }
var sessions = map[string]session{}
var attempts = map[string][]time.Time{}
var accounts = map[string][32]byte{}
type Device struct {
 Monitoring
 ID int64 `json:"id"`
 Name string `json:"name"`
 IP string `json:"ip"`
 Site string `json:"site"`
 Vendor string `json:"vendor"`
 Tags string `json:"tags"`
}

func reply(w http.ResponseWriter, data any) {
 w.Header().Set("Content-Type","application/json")
 json.NewEncoder(w).Encode(data)
}
func login(w http.ResponseWriter, r *http.Request) {
 var input struct { Username, Password string }
 if json.NewDecoder(r.Body).Decode(&input)!=nil {http.Error(w,"Format salah",400);return}
 ip,_,_:=net.SplitHostPort(r.RemoteAddr)
 mu.Lock()
 defer mu.Unlock()
 now:=time.Now()
 for key,s:=range sessions {if !s.Until.After(now){delete(sessions,key)}}
 list:=attempts[ip]
 for len(list)>0 && now.Sub(list[0])>time.Minute {list=list[1:]}
 if len(list)>=8 {http.Error(w,"Coba lagi dalam satu menit",429);return}
 expected,ok:=accounts[input.Username]
 actual:=sha256.Sum256([]byte(input.Password))
 if subtle.ConstantTimeCompare(expected[:],actual[:])!=1 || !ok {
  attempts[ip]=append(list,now)
  http.Error(w,"Akun atau password salah",401);return
 }
 delete(attempts,ip)
 token:=rand.Text()
 sessions[token]=session{input.Username,now.Add(8*time.Hour)}
 http.SetCookie(w,&http.Cookie{Name:"sid",Value:token,Path:"/",HttpOnly:true,SameSite:http.SameSiteStrictMode,Secure:r.TLS!=nil})
 reply(w,input.Username)
}
func allowed(role,method string) bool {
 return role=="admin" || ((role=="viewer" || role=="operator") && method=="GET")
}
func api(w http.ResponseWriter,r *http.Request){
 w.Header().Set("Cache-Control","no-store")
 r.Body=http.MaxBytesReader(w,r.Body,1<<20)
 if r.URL.Path=="/api/login" && r.Method=="POST" {login(w,r);return}
 cookie,err:=r.Cookie("sid")
 if err!=nil {http.Error(w,"Login diperlukan",401);return}
 mu.Lock()
 s:=sessions[cookie.Value]
 logout:=r.URL.Path=="/api/logout" && r.Method=="POST"
 if logout {delete(sessions,cookie.Value)}
 mu.Unlock()
 if logout {http.SetCookie(w,&http.Cookie{Name:"sid",Path:"/",MaxAge:-1,HttpOnly:true});reply(w,true);return}
 if time.Now().After(s.Until){http.Error(w,"Sesi berakhir",401);return}
 if r.URL.Path!="/api/devices" {http.NotFound(w,r);return}
 if !allowed(s.Role,r.Method){http.Error(w,"Khusus admin",403);return}
 switch r.Method {
 case "GET":
  rows,e:=db.QueryContext(r.Context(),inventoryQuery)
  if e!=nil {unavailable(w);return}
  defer rows.Close()
  devices:=[]Device{}
  for rows.Next(){
   var d Device
   if rows.Scan(&d.ID,&d.Name,&d.IP,&d.Site,&d.Vendor,&d.Tags,&d.Paused,&d.Last,&d.History)!=nil {unavailable(w);return}
   d.Enabled=permitted(d.IP)
   d.SNMP=communities[d.IP]!=""
   devices=append(devices,d)
  }
  if rows.Err()!=nil {unavailable(w);return}
  reply(w,map[string]any{"role":s.Role,"devices":devices})
 case "POST":
  var batch []Device
  if strings.HasPrefix(r.Header.Get("Content-Type"),"text/csv"){
   batch,err=readCSV(r.Body)
  } else {
   var d Device
   err=json.NewDecoder(r.Body).Decode(&d)
   batch=[]Device{d}
  }
  if err!=nil || len(batch)==0 || len(batch)>500 {http.Error(w,"Periksa format data. Maksimal 500 perangkat per impor.",400);return}
  for i:=range batch {if !batch[i].valid(){http.Error(w,fmt.Sprintf("Data ke-%d tidak valid. Periksa nama, IP dan site.",i+1),400);return}}
  tx,e:=db.BeginTx(r.Context(),nil)
  if e!=nil {unavailable(w);return}
  defer tx.Rollback()
  var added int64
  for _,d:=range batch {
   res,e:=tx.ExecContext(r.Context(),"INSERT INTO devices(name,ip,site,vendor,tags) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",d.Name,d.IP,d.Site,d.Vendor,d.Tags)
   if e!=nil {unavailable(w);return}
   n,_:=res.RowsAffected();added+=n
  }
  if tx.Commit()!=nil {unavailable(w);return}
  reply(w,map[string]int64{"added":added,"skipped":int64(len(batch))-added})
 case "PUT":
  var d Device
  if json.NewDecoder(r.Body).Decode(&d)!=nil || !d.valid() || d.ID<1 {http.Error(w,"Data tidak valid",400);return}
  result,e:=db.ExecContext(r.Context(),"UPDATE devices SET name=$1,site=$2,vendor=$3,tags=$4,paused=$5 WHERE id=$6 AND ip=$7",d.Name,d.Site,d.Vendor,d.Tags,d.Paused,d.ID,d.IP)
  if e!=nil {http.Error(w,"Gagal menyimpan. Periksa duplikasi IP di site.",409);return}
  if n,_:=result.RowsAffected();n==0 {http.Error(w,"Perangkat berubah atau sudah dihapus",409);return}
  reply(w,true)
 case "DELETE":
  var d Device
  if json.NewDecoder(r.Body).Decode(&d)!=nil || d.ID<1 {http.Error(w,"ID salah",400);return}
  if _,e:=db.ExecContext(r.Context(),"DELETE FROM devices WHERE id=$1",d.ID);e!=nil {unavailable(w);return}
  reply(w,true)
 default: http.Error(w,"Metode tidak didukung",405)
 }
}
func unavailable(w http.ResponseWriter){http.Error(w,"Database tidak tersedia",503)}
func (d *Device) valid() bool {
 for _,p:=range []*string{&d.Name,&d.IP,&d.Site,&d.Vendor,&d.Tags}{
  *p=strings.TrimSpace(*p)
  if len(*p)>128 || strings.IndexFunc(*p,unicode.IsControl)>=0 {return false}
 }
 ip,e:=netip.ParseAddr(d.IP)
 if e!=nil || ip.Zone()!="" || !ip.Unmap().IsGlobalUnicast(){return false}
 d.IP=ip.Unmap().String()
 return d.Name!="" && d.Site!=""
}
func readCSV(body io.Reader)([]Device,error){
 c:=csv.NewReader(body)
 c.FieldsPerRecord=5
 header,e:=c.Read()
 if e!=nil || strings.TrimPrefix(strings.Join(header,","),"\ufeff")!="name,ip,site,vendor,tags" {return nil,fmt.Errorf("header")}
 var result []Device
 for {
  row,e:=c.Read()
  if e==io.EOF{return result,nil}
  if e!=nil || len(result)>=500{return nil,fmt.Errorf("row")}
  result=append(result,Device{Name:row[0],IP:row[1],Site:row[2],Vendor:row[3],Tags:row[4]})
 }
}
func main(){
 for _,role:=range []string{"admin","operator","viewer"}{
  p:=os.Getenv(strings.ToUpper(role)+"_PASSWORD")
  if p=="" && role!="admin"{continue}
  if len(p)<14 {log.Fatal("Password minimal 14 karakter untuk ",role)}
  accounts[role]=sha256.Sum256([]byte(p))
 }
 var err error
 db,err=sql.Open("postgres","")
 if err!=nil {log.Fatal(err)}
 db.SetMaxOpenConns(10)
 _,err=db.Exec(`CREATE TABLE IF NOT EXISTS devices(id bigserial PRIMARY KEY,name text NOT NULL,ip text NOT NULL,site text NOT NULL,vendor text NOT NULL,tags text NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS devices_site_ip ON devices(lower(site),ip)`)
 if err!=nil {log.Fatal(err)}
 startMonitoring()
 assets,_:=fs.Sub(files,"dist")
 mux:=http.NewServeMux()
 mux.HandleFunc("/api/",api)
 mux.Handle("/",http.FileServerFS(assets))
 handler:=http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
  w.Header().Set("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  w.Header().Set("X-Content-Type-Options","nosniff")
  mux.ServeHTTP(w,r)
 })
 srv:=http.Server{Addr:":8080",Handler:http.NewCrossOriginProtection().Handler(handler),ReadTimeout:15*time.Second,WriteTimeout:30*time.Second,IdleTimeout:60*time.Second}
 log.Fatal(srv.ListenAndServe())
}
