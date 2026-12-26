// Vector IoT V60 - passerelle locale vers le VI fourni. Cible .NET Framework 4.8, x86.
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Globalization;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Runtime.InteropServices;
class Passerelle {
    static readonly string root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string file=Path.Combine(root,"LabVIEW","Main_60_Connecte.vi");
    static readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static string host, origin, version="", status="Initialisation", last="", note="", location="copie V60";
    static LVProbe._Application lv;
    static LVProbe.VirtualInstrument vi;
    static int seq=0, runningFrames=0, changes=0, sensorChecks=0;
    static double peak=0;
    static int lastState=-1;
    static bool finish=false, httpTest=false;
    static DateTime nextCheck=DateTime.MinValue;
    static readonly CultureInfo inv=CultureInfo.InvariantCulture;
    static void Report(string msg){
        if (msg!=last) Console.WriteLine(DateTime.Now.ToString("HH:mm:ss")+"  "+msg);
        last=msg;
        string text="VECTOR IoT - Verification LabVIEW 2015\r\n"+DateTime.Now.ToString("s")+
          "\r\nVersion NI : "+version+"\r\nVI : "+Path.GetFileName(file)+" ("+location+")\r\n"+(origin??"")+"\r\n"+msg+
          "\r\nLectures completes : "+seq+"\r\nEn execution : "+runningFrames+
          "\r\nDernier etat : "+lastState+"\r\nChangements etat : "+changes+
          "\r\nVitesse max (km/h) : "+peak.ToString("F2",inv)+"\r\nEcritures relues : "+sensorChecks+
          "\r\n"+note+"\r\n";
        try{File.WriteAllText(Path.Combine(root,"Etat_LabVIEW.txt"),text,Encoding.UTF8);}catch(IOException){}catch(UnauthorizedAccessException){}
    }
    static void Release(){
        if(vi!=null){try{Marshal.FinalReleaseComObject((object)vi);}catch(Exception){}vi=null;}
        if(lv!=null){try{Marshal.FinalReleaseComObject((object)lv);}catch(Exception){}lv=null;}
    }
    static double N(string label){
        status="Lecture de "+label;
        object x=vi.GetControlValue(label);
        if(x==null)throw new Exception("Indicateur absent : "+label);
        double v=Convert.ToDouble(x,inv);
        if(double.IsNaN(v)||double.IsInfinity(v))throw new Exception("Mesure invalide : "+label);
        return v;
    }
    static bool B(string label){return N(label)!=0;}
    static void Diagnose(){
       if(vi==null)return;
       var lines=new List<string>();
       foreach(string f in new[]{"Etat","Vitesse (km/h)","Regime (tr/min)","Carburant (%)","Temp. moteur (deg C)","Liquide de refroidissement (deg C)","Distance (km)","Rapport","Temps 0-100 (s)","Signal du capteur de temperature","Direction : gauche / droite","Ceinture attachee","Portiere fermee","ABS active","Contact du feu de frein","Surchauffe","Alerte vitesse","Porte ouverte","Ceinture","Feu de frein HS","Gauche","Droite","Reserve carburant","ETAT","RAPPORT","VITESSE km/h","REGIME tr/min","ACCELERATEUR %","CARBURANT %","DEMARRER","Message","Date et heure"}){
         try{object x=vi.GetControlValue(f);lines.Add(f+" = "+Convert.ToString(x,inv));}
         catch(Exception e){lines.Add(f+" : erreur "+e.HResult);}
       }
       note=String.Join("\r\n",lines);
    }
    static void Attach(){
        if(!File.Exists(file))throw new FileNotFoundException("Le dossier LabVIEW doit rester a cote du lanceur.");
        status="Ouverture de LabVIEW.Application";
        lv=(LVProbe._Application)Activator.CreateInstance(Type.GetTypeFromProgID("LabVIEW.Application",true));
        version=Convert.ToString(lv.Version,inv);
        status="Ouverture du VI";
        string target=file;
        status="GetVIReference : "+target;
        vi=lv.GetVIReference(target,"",false,0);
        if(vi==null)throw new Exception("Pas de reference de VI.");
        status="Lecture du chemin du VI";
        string actual=Convert.ToString(vi.Path,inv);
        if(!String.Equals(Path.GetFullPath(actual),Path.GetFullPath(file),StringComparison.OrdinalIgnoreCase))
            throw new Exception("Une autre copie du VI est ouverte. Fermez-la apres sauvegarde puis relancez.");
        status="Verification ExecState";
        int exec=(int)vi.ExecState;
        if(exec==0)throw new Exception("VI non executable. Consultez la liste des erreurs de LabVIEW.");
        status="Ouverture de la face avant";
        if((int)vi.FPState!=1&&(int)vi.FPState!=5)vi.OpenFrontPanel(true,LVProbe.FPStateEnum.eVisible);
        if(exec==1){
            status="Demarrage de la boucle du VI";
            vi.Run(true);
        }
        Report("VI ouvert. Utilisez DEMARRER et ACCELERER sur la face avant.");
    }
    static object Read(){
        if(vi==null)return new {ok=false,error=last};
        status="Lecture des indicateurs";
        int exec=(int)vi.ExecState;
        int state=(int)N("Etat");
        double speed=N("Vitesse (km/h)");
        var values=new {
          stateCode=state,speed=speed,rpm=N("Regime (tr/min)"),fuel=N("Carburant (%)"),
          temp=N("Temp. moteur (deg C)"),coolant=N("Liquide de refroidissement (deg C)"),
          distance=N("Distance (km)"),gear=N("Rapport"),time0100=N("Temps 0-100 (s)"),
          inputs=new {tempSensor=N("Signal du capteur de temperature"),direction=N("Direction : gauche / droite"),
             seatbelt=B("Ceinture attachee"),doorClosed=B("Portiere fermee"),abs=B("ABS active"),
             brakeSwitch=B("Contact du feu de frein")},
          warnings=new {temp=B("Surchauffe"),speed=B("Alerte vitesse"),door=B("Porte ouverte"),seatbelt=B("Ceinture"),
             brakeLight=B("Feu de frein HS"),left=B("Gauche"),right=B("Droite"),fuel=B("Reserve carburant"),abs=!B("ABS active")}
        };
        if(state<0||state>6)throw new Exception("Etat du VI hors plage.");
        bool run=exec==2||exec==3;
        if(run)runningFrames++;
        if(lastState>=0&&state!=lastState)changes++;
        if(lastState!=state||seq%25==0){
            lastState=state;
            Report(run?"VI actif - etat "+state:"VI arrete. Relancez le VI depuis LabVIEW.");
        }
        seq++;lastState=state;peak=Math.Max(speed,peak);
        return new {ok=true,source="LabVIEW",version=version,running=run,seq=seq,values=values};
    }
    static object Set(string key,string value){
        if(vi==null||((int)vi.ExecState!=2&&(int)vi.ExecState!=3))return new{ok=false,error="VI inactif."};
        string label;double n;
        if(!Double.TryParse(value,NumberStyles.AllowLeadingSign|NumberStyles.AllowDecimalPoint,inv,out n)||double.IsNaN(n)||double.IsInfinity(n))
            return new{ok=false,error="Valeur incorrecte."};
        bool bit=false;
        switch(key){
            case "tempSensor":label="Signal du capteur de temperature";if(n<0||n>120)throw new ArgumentException("Plage 0 a 120 degres.");break;
            case "direction":label="Direction : gauche / droite";if(n!=-1&&n!=0&&n!=1)throw new ArgumentException("Direction incorrecte.");break;
            case "seatbelt":label="Ceinture attachee";bit=true;break;
            case "doorClosed":label="Portiere fermee";bit=true;break;
            case "abs":label="ABS active";bit=true;break;
            case "brakeSwitch":label="Contact du feu de frein";bit=true;break;
            default:return new{ok=false,error="Commande indisponible."};
        }
        if(bit&&n!=0&&n!=1)throw new ArgumentException("Commande booleenne incorrecte.");
        status="Ecriture du capteur "+key;
        object val=bit?(object)(n==1):(object)n;
        vi.SetControlValue(label,val);
        if(Math.Abs(N(label)-n)>.001)throw new Exception("Ecriture non confirmee par le VI.");
        sensorChecks++;
        note="Dernier capteur confirme : "+key+" = "+value;
        Report("Capteur confirme par le VI : "+key);
        return new{ok=true};
    }
    static void Reply(NetworkStream s,int code,string type,byte[] body){
        string header="HTTP/1.1 "+code+(code==200?" OK":" Error")+"\r\nContent-Type: "+type+
          "; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: "+body.Length+"\r\n\r\n";
        byte[] h=Encoding.ASCII.GetBytes(header);s.Write(h,0,h.Length);s.Write(body,0,body.Length);
    }
    static void Message(NetworkStream s,int code,object data){
        Reply(s,code,"application/json",Encoding.UTF8.GetBytes(json.Serialize(data)));
    }
    static void Serve(TcpClient client){
        client.ReceiveTimeout=1800;client.SendTimeout=1800;
        using(var s=client.GetStream()){
          var buffer=new byte[12288];int count=0;
          while(count<buffer.Length){
            int c=s.ReadByte();if(c<0)return;buffer[count++]=(byte)c;
            if(count>=4&&c==10&&buffer[count-2]==13&&buffer[count-3]==10&&buffer[count-4]==13)break;
          }
          if(count==buffer.Length)return;
          string[] lines=Encoding.ASCII.GetString(buffer,0,count).Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
          if(lines.Length==0)return;
          string[] req=lines[0].Split(' ');
          if(req.Length!=3)return;
          var headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
          for(int i=1;i<lines.Length;i++){
            int split=lines[i].IndexOf(':');if(split<1)return;
            headers[lines[i].Substring(0,split)]=lines[i].Substring(split+1).Trim();
          }
          if(!headers.ContainsKey("Host")||headers["Host"]!=host){Message(s,403,new{ok=false});return;}
          if(req[0]=="GET"&&(req[1]=="/"||req[1]=="/index.html")){
            string html=File.ReadAllText(Path.Combine(root,"index.html"),Encoding.UTF8).Replace("<body data-source=\"demo\">","<body data-source=\"labview\">");
            Reply(s,200,"text/html",Encoding.UTF8.GetBytes(html));return;
          }
          if(!headers.ContainsKey("X-Vector-IoT")||headers["X-Vector-IoT"]!="V60"||
             (headers.ContainsKey("Origin")&&headers["Origin"]!=origin)){
            Message(s,403,new{ok=false});return;
          }
          try{
            if(req[0]=="GET"&&req[1]=="/api/mesures"){Message(s,200,Read());return;}
            string[] parts=req[1].Split('/');
            if(req[0]=="POST"&&headers.ContainsKey("Origin")&&headers["Origin"]==origin&&parts.Length==5&&parts[1]=="api"&&parts[2]=="capteur"){
              Message(s,200,Set(parts[3],parts[4]));return;
            }
            Message(s,404,new{ok=false});
          }catch(Exception e){string reason=status+" : "+e.Message;Report(reason);Message(s,200,new{ok=false,error=reason});}
        }
    }
    [STAThread] static int Main(string[] args){
        Console.OutputEncoding=Encoding.UTF8;
        Thread.CurrentThread.CurrentCulture=inv;
        httpTest=args.Length==1&&args[0]=="--test-http";
        bool diagnostic=args.Length==1&&args[0]=="--diagnostic";
        var listener=new TcpListener(IPAddress.Loopback,0);
        try{
            Console.WriteLine("VECTOR IoT 60 - LabVIEW 2015 / Connexion locale");
            if(!httpTest){
              Report("Connexion au serveur ActiveX...");
              Attach();
              Thread.Sleep(350);
              Read();
              if(diagnostic){Report("Lecture terminee.");return 0;}
            }else last="Test HTTP sans VI. Aucune mesure disponible.";
            listener.Start(8);host="127.0.0.1:"+((IPEndPoint)listener.LocalEndpoint).Port;origin="http://"+host;
            if(!httpTest)Report("Liaison ouverte. Cliquez sur DEMARRER puis ACCELERER dans LabVIEW.");
            Console.WriteLine(origin+"/");
            Console.WriteLine("Gardez cette fenetre ouverte. Ctrl+C ferme la passerelle. QUITTER arrete le VI.");
            if(!httpTest)try{Process.Start(new ProcessStartInfo(origin+"/"){UseShellExecute=true});}catch(Exception){Console.WriteLine("Ouvrez le lien ci-dessus dans votre navigateur.");}
            Console.CancelKeyPress+=(sender,e)=>{e.Cancel=true;finish=true;};
            DateTime limit=DateTime.UtcNow.AddMinutes(15);
            while(!finish && (!httpTest||DateTime.UtcNow<limit)){
              if(listener.Pending()){
                using(TcpClient client=listener.AcceptTcpClient()){
                    try{Serve(client);}catch(IOException){}catch(SocketException){}
                }
              }else Thread.Sleep(12);
              if(!httpTest&&DateTime.UtcNow>=nextCheck){
                nextCheck=DateTime.UtcNow.AddSeconds(1);
                try{Read();}catch(Exception ex){Report(status+" : "+ex.Message);}
              }
            }
            return 0;
        }catch(Exception ex){
            if(status.StartsWith("Lecture de "))Diagnose();
            Report(status+" : "+ex.Message+" (0x"+ex.HResult.ToString("X8")+")");
            if(!diagnostic&&!httpTest){Console.WriteLine("Consultez Etat_LabVIEW.txt. Fermeture dans 8 s.");Thread.Sleep(8000);}
            return 1;
        }finally{listener.Stop();Release();}
    }
}

