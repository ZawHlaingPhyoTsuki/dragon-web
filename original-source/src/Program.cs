using System;
using System.IO;
using System.Diagnostics;
using System.Collections.Generic;
using System.Threading;
using System.Globalization;
using P=System.IntPtr;
class Program{
    public static void Inspect(string[] args){
        string prefix="review/"+args[1];
        var files=new List<string>();
        var watch=Stopwatch.StartNew();Land ground=new Land();
        Console.WriteLine("Ground loaded in "+watch.Elapsed.TotalSeconds.ToString("F2")+"s");
        using(Budget budget=new Budget(false))
        using(Painter painter=new Painter(P.Zero,ground)){
            Console.WriteLine("Scene ready in "+watch.Elapsed.TotalSeconds.ToString("F2")+"s. "+budget.Stats);
            byte[] rgba=new byte[1920*1080*4];
            for(int i=2;i<args.Length;i++){
                float time=float.Parse(args[i],CultureInfo.InvariantCulture);
                Pose a=Journey.At(time);Camera c=Journey.Shot(a);
                budget.Begin();watch.Restart();painter.Draw(a,c);painter.d.ReadPixels(rgba);watch.Stop();budget.End();
                string path=prefix+"-"+time.ToString("00.00")+".png";Images.Save(rgba,path);files.Add(path);
                Console.WriteLine("{0} at {1} above {2:F2} m, {3}ms. {4}",path,a.p,a.p.y-ground.Floor(a.p),watch.ElapsedMilliseconds,budget.Stats);
            }
        }
        if(files.Count>1)Images.Sheet(prefix+".png",files.ToArray(),files.Count<=4?2:3,files.Count<=4?768:576);
    }
    public static void Course(){
        Land land=new Land();
        float min=1000;
        for(int i=0;i<Journey.Count;i++){
            Pose pose=Journey.At(i/60f);Camera c=Journey.Shot(pose);
            float dy=pose.p.y-land.Floor(pose.p),cy=c.p.y-land.Floor(c.p);
            min=M.Min(min,cy);
            if(i%60==0||dy<1||cy<1)Console.WriteLine("t={0:F2} {1} height {2:F2}, cam {3:F2}, pitch {4:F1}, bank {5:F1}",i/60f,pose.p,dy,cy,pose.pitch/M.Deg,pose.bank/M.Deg);
        }
        Console.WriteLine("Minimum camera clearance "+min);
    }
    [STAThread] static int Main(string[] args){
        Directory.SetCurrentDirectory(AppDomain.CurrentDomain.BaseDirectory);
        Thread.CurrentThread.CurrentCulture=CultureInfo.InvariantCulture;
        try{
            foreach(string folder in new[]{"work","tmp","data","review","frames","Stills"})Directory.CreateDirectory(folder);
            string command=args.Length>0?args[0]:"play";
            Budget.Measuring=command!="play";Budget.Offline=command=="capture";
            if(Budget.Measuring&&File.Exists("work/ceiling.txt")){
                float cap;
                if(float.TryParse(File.ReadAllText("work/ceiling.txt"),out cap))Budget.Ceiling=Math.Max(2,Math.Min(Budget.Offline?90:57,cap));
            }
            switch(command){
                case "play":Game.Launch(false);break;
                case "portrait":Trials.Portrait(args[1]);break;
                case "span":Trials.Span();break;
                case "audit":Trials.Visibility(args);break;
                case "profile":Device.Analyze=true;goto case "benchmark";
                case "pace":Game.Probe=true;Game.Upper=args.Length>1&&args[1]=="ultra";Game.Ride=args.Length>2&&args[2]=="ride";
                    Game.Lap=Game.Ride||args.Length>2&&args[2]=="lap";Game.Launch(true);break;
                case "benchmark":Game.Benchmark=true;Game.Launch(true);break;
                case "window-test":Game.Launch(true);break;
                case "budget":using(Budget b=new Budget(false)){Console.WriteLine(b.Stats);Thread.Sleep(args.Length>1?int.Parse(args[1])*1000:1400);Console.WriteLine(b.Stats);}break;
                case "score":Score.Make();break;
                case "verify":Film.Verify(false);break;
                case "verify-test":Film.Verify(true);break;
                case "codec":Film.Test();break;
                case "preview":Capture.Preview(args);break;
                case "capture":Capture.Render(args);break;
                case "encode":Capture.Encode();break;
                case "status":Console.WriteLine(Capture.Next());break;
                case "trial":Trials.Check();break;
                case "ride-test":RideTest.Run();break;
                case "ride-world":RideTest.Run(true);break;
                case "turn-test":RideTest.Run(true,true);break;
                case "course":Course();break;
                case "inspect":Inspect(args);break;
                default:Console.WriteLine("Use Kingdom.exe inspect name 0 10 20 30 42");break;
            }
        }catch(Exception e){File.WriteAllText("work/error.log",e.ToString());Console.WriteLine(e);if(args.Length==0)System.Windows.Forms.MessageBox.Show(e.Message,"Above the Forgotten Kingdom");return 1;}
        return 0;
    }
}