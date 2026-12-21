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
