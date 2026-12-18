using System;
using System.IO;

static class RideTest{
    public static void Run(bool full=false,bool quick=false){
        Land land=new Land();
        if(!full)Path(land,null);
        else using(Budget budget=new Budget(false))using(Painter paint=new Painter(IntPtr.Zero,land)){
            budget.Begin();if(!quick)Path(land,paint);
            Console.WriteLine(budget.Stats);
            HardTurns(land,paint);
            if(!quick)ShowFlight(land,paint,budget);
        }
    }
    static void Path(Land land,Painter paint){
        Flight ride=paint==null?new Flight(land,null,null,null):new Flight(land,paint.city,paint.stone,paint.grove);
        using(StreamWriter log=new StreamWriter(paint==null?"work/approach.csv":"work/assistance.csv")){
            log.WriteLine("case,seconds,x,y,z,mode,pitch,roll,clearance,camera,course,stars");
            for(int j=0;j<6;j++){
                int hz=j==1?30:j==2?88:60;
                ride.Reset();ride.assist=j!=3;ride.comfort=j==1||j==5;
                ride.TakeOff();
                float gap=10000,cam=10000,rate=0;
                int prev=0;
                for(int k=0;k<hz*43;k++){
                    float dt=1f/hz,t=k*dt;
                    Input keys=new Input();
                    if(j==4&&t>5&&t<5.49f)keys.bank=.694f;
                    if(j==5&&t>13&&t<14)keys.climb=.45f;
                    V f=ride.camera.axis.f;
                    ride.Step(keys,dt);
                    rate=M.Max(rate,(f-ride.camera.axis.f).Len/M.Deg*hz);
                    Pose a=ride.pose;
                    float body=a.p.y-land.Floor(a.p);
                    float eye=ride.camera.p.y-land.Floor(ride.camera.p);
                    gap=M.Min(gap,body);cam=M.Min(cam,eye);
                    if(k%Math.Max(1,hz/5)==0||prev!=ride.Found)
                        log.WriteLine("{0},{1:F2},{2:F2},{3:F2},{4:F2},{5},{6:F1},{7:F1},{8:F2},{9:F2},{10:F2},{11}",j,t,a.p.x,a.p.y,a.p.z,ride.mode,a.pitch/M.Deg,a.bank/M.Deg,body,eye,Journey.Route(a.p.z),ride.Found);
                    prev=ride.Found;
                }
                Console.WriteLine("Route {0} at {1} Hz. Bells {2}/6, position {3}, minimum gaps {4:F2}/{5:F2}, max camera turn {6:F2}",j,hz,ride.Found,ride.pose.p,gap,cam,rate);
            }
        }
        ride.Return();
        float motion=0,view=0;
        for(int k=0;k<260;k++){
            V prev=ride.pose.p,eye=ride.camera.p;
            ride.Step(new Input(),1f/60);
            if(ride.veil<.9f){
                motion=M.Max(motion,(ride.pose.p-prev).Len*60);
                view=M.Max(view,(ride.camera.p-eye).Len*60);
            }
        }
        if(ride.mode!=Flight.State.Perched)throw new Exception("Approach failure");
        Console.WriteLine("Return to cliff passed. Max visible speed {0:F2} m/s, eye {1:F2} m/s",motion,view);
    }
    static void HardTurns(Land land,Painter p){
        Flight game=new Flight(land,p.city,p.stone,p.grove);
        Wyrm body=new Wyrm(null,land);
        float[] launch={7.91f,9.29f,11.89f,12.313f,13.26f,14.74f,15.41f,16.72f,17.14f,18.3f,19.6f,20.84f,21.359f,22.57f,23.64f,24.92f,25.91f,27.9f,32.1f,39.27f};
        float clearance=999,eye=999,arm=999,origin=0,top=0,wing=999,turn=0;
        int count=0,outside=0,travel=0;float fovMax=0,maxStep=0;
        using(StreamWriter report=new StreamWriter("work/hard-turns.csv")){
            report.WriteLine("time,case,elapsed,x,y,z,air,eye,boom,framing,span,wing,rotation,fov,jump,distance");
            for(int j=0;j<launch.Length;j++)for(int test=0;test<4;test++){
                game.Reset();game.comfort=test==3;game.assist=false;
                game.Tour();game.cinematic=launch[j];game.Step(new Input(),0);game.Tour();
                float sign=test%2==0?1:-1;
                for(int f=0;f<234;f++){
                    Input keys=new Input{bank=sign,climb=test==0?-.276f:test==3?.31f:0,drive=test==2?1:0,brake=test==1?1:0};
                    if(test==3&&f>50){keys.bank=1;keys.lookX=.81f;keys.lookY=.21f;}
                    Camera old=game.camera;game.Step(keys,1/60f);
                    Pose a=game.pose;Camera c=game.camera;float ag=a.p.y-land.Floor(a.p),eg=c.p.y-land.Floor(c.p);
                    float rate=(old.axis.f-c.axis.f).Len*60/M.Deg;
                    fovMax=M.Max(fovMax,c.fov);maxStep=M.Max(maxStep,M.Abs(old.fov-c.fov));
                    V delta=a.p-c.p;
                    float bx=M.Abs(delta.Dot(c.axis.r))*9/16,by=M.Abs(delta.Dot(c.axis.u));
                    float off=M.Max(bx,by)/(delta.Dot(c.axis.f)*c.Tan);
                    float low=eg;
                    for(int s=1;s<25;s++){
                        V pt=V.Lerp(a.p,c.p,s*.04f);low=M.Min(low,pt.y-land.Floor(pt));
                    }
                    body.PoseRig(a);
                    float span=0,dirt=500;
                    for(int s=-1;s<=1;s+=2){
                        V pos=a.p+a.Axis.Local(body.Tip(s)),q=pos-c.p;
                        float width=M.Max(M.Abs(q.Dot(c.axis.r))*9/16,M.Abs(q.Dot(c.axis.u)))/(q.Dot(c.axis.f)*c.Tan);
                        dirt=M.Min(dirt,pos.y-land.Floor(pos));
                        span=M.Max(span,width);
                    }
                    if(float.IsNaN(span)||float.IsNaN(rate)||float.IsNaN(off)||off>.8f||eg<.01f)throw new Exception("Unstable chase");
                    if(span>1)outside++;
                    count++;
                    float t=f/60f;
                    if(f%6==0||low<.25f||span>1||dirt<0||rate>136||M.Abs(c.fov-old.fov)>.45f||c.fov>68)
                        report.WriteLine("{0},{1},{2:F3},{3:F2},{4:F2},{5:F2},{6:F3},{7:F3},{8:F3},{9:F3},{10:F3},{11:F3},{12:F2},{13:F2},{14:F3},{15:F2}",launch[j],test,t,a.p.x,a.p.y,a.p.z,ag,eg,low,off,span,dirt,rate,c.fov,M.Abs(c.fov-old.fov),delta.Len);
                    origin=M.Max(origin,off);top=M.Max(top,span);arm=M.Min(arm,low);turn=M.Max(turn,rate);
                    clearance=M.Min(clearance,ag);eye=M.Min(eye,eg);wing=M.Min(wing,dirt);
                }
                travel++;
            }
        }
        Console.WriteLine("{0} hard turns, {1} frames. Ground {2:F3} lens {3:F3} line {4:F3} tip {5:F3}",travel,count,clearance,eye,arm,wing);
        Console.WriteLine("FOV peak {0:F2}, max step {1:F2}",fovMax,maxStep);
        Console.WriteLine("Projection max body {0:F3}, wing {1:F3}, outside {2}. Rotation {3:F1}",origin,top,outside,turn);
    }
    static void ShowFlight(Land land,Painter p,Budget b){
        Flight g=new Flight(land,p.city,p.stone,p.grove);Lettering ui=new Lettering(p.d);
        var files=new System.Collections.Generic.List<string>();byte[] px=new byte[1920*1080*4];
        Action<string> shot=name=>{
            p.clearView=g.mode==Flight.State.Free;p.manual=true;p.path=g.assist&&p.clearView;p.ultra=true;
            b.Begin();p.Draw(g.pose,g.camera);ui.Draw(g);p.d.ReadPixels(px);b.End();
            string file="review/v2/player-"+name+".png";Images.Save(px,file);files.Add(file);
        };
        g.assist=true;g.TakeOff();int n=0;
        for(int k=0;k<2240;k++){
            g.Step(new Input(),1/60f);
            if(k==86||k==573||k==711||k==781||k==1114||k==1395||k==1543||k==1944)shot("flight-"+(++n));
        }
        g.Return();
        for(int k=0;k<240;k++){
            g.Step(new Input(),1/60f);
            if(k==47||k==112||k==165||k==198)shot("home-"+k);
        }
        Images.Sheet("review/v2/05-flight.png",files.ToArray(),3,480);
    }
}
