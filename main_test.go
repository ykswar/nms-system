package main
import ("testing";"strings")
func TestInventory(t *testing.T){
 rows,e:=readCSV(strings.NewReader("name,ip,site,vendor,tags\nedge,192.0.2.1,JKT,Cisco,\"core,wan\""))
 if e!=nil || len(rows)!=1 || !rows[0].valid() || rows[0].Tags!="core,wan"{t.Fatal(rows,e)}
 for _,ip:=range []string{"127.0.0.1","::","bad","224.0.0.1"} {
  rows[0].IP=ip
  if rows[0].valid(){t.Fatal(ip)}
 }
 if _,e=readCSV(strings.NewReader("a,b,c,d,e"));e==nil{t.Fatal("header")}
}
func TestRoles(t *testing.T){
 for _,role:=range []string{"viewer","operator"}{
  if !allowed(role,"GET") || allowed(role,"POST") || allowed(role,"DELETE"){t.Fatal(role)}
 }
 if !allowed("admin","POST") || allowed("","GET"){t.Fatal("access")}
}

func TestPing(t *testing.T){
 for _,tc:=range []struct{raw,want string}{
  {"3 packets transmitted, 3 received, 0% packet loss\nrtt min/avg/max/mdev = 1.0/2.5/4.0/1.0 ms","up"},
  {"3 packets transmitted, 2 received, 33% packet loss\nrtt min/avg/max/mdev = 1.0/2.5/4.0/1.0 ms","degraded"},
  {"3 packets transmitted, 0 received, 100% packet loss","down"},
  {"permission denied","unknown"},
 }{
  got,ms,loss:=parsePing(tc.raw)
  if got!=tc.want || (ms!=nil && *ms!=2.5) || (got=="down" && (ms!=nil || *loss!=100)) {t.Fatal(tc,got)}
 }
 if permitted("192.0.2.1") || allowed("operator","PUT"){t.Fatal("unexpected permission")}
}
