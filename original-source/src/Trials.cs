using System;
using System.Collections.Generic;
using System.IO;
using System.Diagnostics;
using P=System.IntPtr;
static class Trials{
    static void Require(bool value,string message){if(!value)throw new Exception("Check failed. "+message);}
    public static void Visibility(string[] args){
        Land land=new Land();
        int step=args.Length>1?Math.Max(1,int.Parse(args[1])):1;
        byte[] mask=new byte[1920*1080*4];
        using(Budget b=new Budget(false))using(Painter p=new Painter(P.Zero,land))
        using(StreamWriter f=new StreamWriter("work/visibility.csv")){
            p.visibility=true;
            f.WriteLine("frame,seconds,visible_body,center_block,close,air,eye");
            int weak=int.MaxValue,worst=0,failure=0,block=0;
            float minFloor=10000,minCam=10000;
            for(int index=0;index<Journey.Count;index+=step){
                float t=index/60f;
                Pose a=Journey.At(t);Camera c=Journey.Shot(a);
                b.Begin();p.Draw(a,c);p.d.ReadPixels(mask);b.End();
                int visible=0,blocked=0,near=0;
                for(int y=0;y<1080;y+=4)for(int x=0;x<1920;x+=4){
                    int j=(y*1920+x)*4;
                    if(mask[j+2]>127)visible++;
                    if(mask[j+1]>127)near++;
                    if(x>=830&&x<1090&&y>=438&&y<781&&mask[j]>127)blocked++;
                }
                float floor=a.p.y-land.Floor(a.p),eye=c.p.y-land.Floor(c.p);
                minFloor=M.Min(floor,minFloor);minCam=M.Min(eye,minCam);
                if(blocked>block)block=blocked;
                if(visible<weak){worst=index;weak=visible;}
                if(visible<1100||blocked>620||near>12000)failure++;
                f.WriteLine("{0},{1:F4},{2},{3},{4},{5:F3},{6:F3}",index,t,visible,blocked,near,floor,eye);
                if(index%240==0){Console.WriteLine("Checked "+index+". "+b.Stats);f.Flush();}
            }
            Console.WriteLine("Minimum body samples {0} at {1:F2}s, biggest center obstruction {2}, potential problems {3}, minimum clearance {4:F2} and {5:F2}",weak,worst/60f,block,failure,minFloor,minCam);
        }
    }
    public static void Portrait(string name){
        Land land=new Land();byte[] pixels=new byte[1920*1080*4];
        var files=new List<string>();
        using(Budget b=new Budget(false))using(Painter p=new Painter(P.Zero,land)){
            float[,] angles={
                {0,-1.21f,4.6f,17.2f,2.5f},{.4f,2.82f,2.66f,14.51f,3.66f},
                {6.1f,1.6f,2.53f,19,0},{12.5f,-.71f,6.21f,24.6f,-1.4f},
                {15,-2.7f,1.64f,21.5f,2.21f},{22.97f,1.041f,.97f,18.6f,1.76f},
                {36.5f,-1.793f,2.3f,19.42f,1.9f},{39.3f,2.6f,1.37f,12,4.74f},
                {42.91f,.39f,-5,24.21f,0}
            };
            for(int k=0;k<angles.GetLength(0);k++){
                Pose pose=Journey.At(angles[k,0]);
                Axes ax=new Axes(pose.yaw+angles[k,1],0,0);
                V focus=pose.p+V.Y*1.21f+pose.Axis.f*angles[k,4];
                Camera cam=new Camera{p=focus-ax.f*angles[k,3]+V.Y*angles[k,2],fov=48};
                cam.axis=new Axes(focus-cam.p,V.Y);
                p.clearView=true;
                b.Begin();p.Draw(pose,cam);p.d.ReadPixels(pixels);b.End();
                string path="review/"+name+"-"+k+".png";Images.Save(pixels,path);files.Add(path);
            }
            Console.WriteLine("Orbit camera test. "+b.Stats);
        }
        Images.Sheet("review/"+name+".png",files.ToArray(),3,576);
    }
    public static void Span(){
        Land land=new Land();Wyrm w=new Wyrm(null,land);
        int total=0;float change=0;int peak=0;
        V f=Journey.Shot(Journey.At(0)).axis.f;
        using(StreamWriter log=new StreamWriter("work/clearance.csv")){
            log.WriteLine("t,left,right,tail,turn");
            for(int k=0;k<Journey.Seconds;k++){
                V low=new V(999,999,999);
                for(int i=k*60;i<(k+1)*60;i++){
                    float t=i/60f;Pose a=Journey.At(t);
                    V min=w.Clearance(a,land);
                    low.x=M.Min(low.x,min.x);low.y=M.Min(low.y,min.y);low.z=M.Min(low.z,min.z);
                    V next=Journey.Shot(a).axis.f;
                    float turn=(f-next).Len/M.Deg*60;
                    if(turn>change){change=turn;peak=i;}f=next;
                    log.WriteLine("{0:F4},{1:F2},{2:F2},{3:F2},{4:F2}",t,min.x,min.y,min.z,turn);
                    if(min.x<0||min.y<0||min.z<0)total++;
                }
                if(low.x<2||low.y<2||low.z<2)Console.WriteLine(k+"s minimum L R spine "+low);
            }
        }
        Console.WriteLine("Frames below terrain or water "+total+". Max camera yaw/pitch rate "+change+" deg/s at "+peak/60f);
    }
    public static void Check(){
        Land land=new Land();
        using(Budget b=new Budget(false))using(Painter paint=new Painter(P.Zero,land)){
            Flight g=new Flight(land,paint.city,paint.stone,paint.grove);
            Lettering ui=new Lettering(paint.d);Input idle=new Input();
            var files=new List<string>();byte[] bytes=new byte[1920*1080*4];
            Action<string> capture=name=>{
                string file="review/control-"+name+".png";
                paint.clearView=g.mode==Flight.State.Free;
                paint.manual=g.mode!=Flight.State.Guided;
                b.Begin();paint.Draw(g.pose,g.camera);ui.Draw(g);paint.d.ReadPixels(bytes);b.End();
                Images.Save(bytes,file);files.Add(file);Console.WriteLine("{0}: {1} v {2:F1} dt {3:F1}",name,g.pose.p,g.pose.speed,g.elapsed);
            };
            capture("cliff");g.help=g.paused=true;capture("keys");g.help=g.paused=false;
            g.TakeOff();
            float minBody=1000,minEye=1000;
            for(int frame=0;frame<3600;frame++){
                Input c=new Input();float t=frame/60f;
                if(t>4&&t<7)c.climb=1;
                if(t>=7&&t<11)c.bank=.641f;
                if(t>=11&&t<14)c.climb=-1;
                if(t>=14&&t<16)c.brake=1;
                if(t>=16&&t<19){c.drive=1;c.bank=-.75f;}
                if(t>=19&&t<23)c.beat=1;
                if(t>=23){c.climb=.12f*M.Sin(t*.345f);c.bank=.56f*M.Cos(t*.45f);}
                g.Step(c,1/60f);
                if(frame==239)Require(g.mode==Flight.State.Free,"manual release");
                if(frame==222||frame==325||frame==524||frame==815||frame==999||frame==1228||frame==1648||frame==2881)
                    capture("free-"+frame);
                if(frame>220)minBody=Math.Min(minBody,g.pose.p.y-land.Floor(g.pose.p));
                minEye=Math.Min(minEye,g.camera.p.y-land.Floor(g.camera.p));
                Require(!float.IsNaN(g.camera.axis.f.y)&&g.pose.p.Len<15000&&Math.Abs(g.camera.axis.f.Len2-1)<.02f,"finite camera");
            }
            Console.WriteLine("Free flight: closest ground {0:F3} eye {1:F3}",minBody,minEye);
            Require(minBody>2&&minEye>1,"safe air path");
            V frozen=g.pose.p;g.paused=true;g.Step(new Input{drive=1},.05f);
            Require((g.pose.p-frozen).Len<.0001f,"pause");
            g.Reset();Require(g.mode==Flight.State.Perched,"reset");
            g.Tour();for(int frame=0;frame<1050;frame++)g.Step(idle,1/60f);
            V original=g.pose.p;g.Step(new Input{bank=1},1/60f);
            Require(g.mode==Flight.State.Free&&(g.pose.p-original).Len<2.5f,"guided transfer");
            capture("takeover");
            g.Tour();for(int frame=0;frame<2584;frame++)g.Step(idle,1/60f);
            Require(g.mode==Flight.State.Free,"tour completes");capture("free-at-end");
            Images.Sheet("review/control-trial.png",files.ToArray(),3,480);
            // Pull up under each gate, then bank off the guide near the arch.
            // Exercise the shoulder camera while the beams pass the lens.
            files.Clear();
            float[] starts={12.75f,15.5f,18.25f,25};
            float[] gates={574,738,895,1352};
            float fastest=0,nearest=100,farthest=0;
            for(int k=0;k<starts.Length;k++){
                var poses=new List<Pose>();var views=new List<Camera>();
                g.Reset();g.Tour();g.cinematic=starts[k];g.Step(idle,0);g.Tour();
                Input action=k==3?new Input{bank=1}:new Input{climb=1};
                int center=0;float best=float.MaxValue;
                for(int i=0;i<147;i++){
                    Camera before=g.camera;g.Step(action,1/60f);
                    float delta=M.Abs(g.camera.p.z-gates[k]);
                    if(delta<best){best=delta;center=i;}
                    float distance=(g.camera.p-g.pose.p).Len;
                    fastest=M.Max(fastest,(g.camera.p-before.p).Len*60);
                    nearest=M.Min(nearest,distance);farthest=M.Max(farthest,distance);
                    poses.Add(g.pose);views.Add(g.camera);
                }
                center=Math.Min(center,poses.Count-10);
                foreach(int lead in new[]{-11,-4,0,8}){
                    int frame=Math.Max(0,Math.Min(poses.Count-1,center+lead));
                    g.camera=views[frame];g.pose=poses[frame];
                    capture("turn-"+(k+1)+"-"+(lead+11).ToString("00"));
                }
            }
            Images.Sheet("review/control-turns.png",files.ToArray(),4,480);
            Console.WriteLine("Guided handoffs. Distance {0:F2}-{1:F2} m, peak camera speed {2:F2} m/s.",nearest,farthest,fastest);
            Require(nearest>15&&farthest<39&&fastest<155,"moving chase camera");
            Console.WriteLine("Control checks passed. "+b.Stats);
        }
    }
}