package main

import (
 "net"
 "testing"
 "time"

 snmp "github.com/gosnmp/gosnmp"
)

// Respond to a single request on an ephemeral loopback socket.
func TestAgent(t *testing.T){
 conn,err:=net.ListenUDP("udp4",&net.UDPAddr{IP:net.IPv4(127,0,0,1)})
 if err!=nil{t.Fatal(err)}
 defer conn.Close()
 conn.SetDeadline(time.Now().Add(4*time.Second))
 done:=make(chan error,1)
 go func(){
  buf:=make([]byte,2048)
  n,addr,e:=conn.ReadFromUDP(buf)
  if e!=nil{done<-e;return}
  decoder:=&snmp.GoSNMP{}
  packet,e:=decoder.SnmpDecodePacket(buf[:n])
  if e!=nil{done<-e;return}
  if len(packet.Variables)!=1 || packet.Variables[0].Name!=".1.3.6.1.2.1.1.3.0" || packet.Community!="ci-only" {
   t.Error("unexpected request");done<-nil;return
  }
  packet.PDUType=snmp.GetResponse
  packet.Variables[0].Type=snmp.TimeTicks
  packet.Variables[0].Value=uint32(123400)
  raw,e:=packet.MarshalMsg()
  if e==nil{_,e=conn.WriteToUDP(raw,addr)}
  done<-e
 }()
 status,seconds:=getUptime("127.0.0.1","ci-only",uint16(conn.LocalAddr().(*net.UDPAddr).Port))
 if e:=<-done;e!=nil{t.Fatal(e)}
 if status!="ok" || seconds==nil || *seconds!=1234{t.Fatal("uptime conversion failed")}
}
