using System;
sealed partial class Flight{
    public bool assist,comfort,invert,ultra;
    public int visited,bell=-1;
    public float bellTime=20,veil,noticeTime=30;
    public string notice="";
    float throttle,brakes,wingPress,releasePitch,calm;
    float linePitch,lineRate,lineRoll,lineSpeed,guideMix,leftGuard,rightGuard;
    public float Skimming{get{return M.S(21,4,pose.p.y-ground.Floor(pose.p));}}
    public int Found{
        get{int n=0;for(int b=0;b<6;b++)if((visited&(1<<b))!=0)n++;return n;}
    }
    public void Tell(string info){notice=info;noticeTime=0;}
    void Visit(){
        if(pose.p.z<544||pose.p.z>1807)return;
        for(int j=0;j<6;j++){
            if((visited&(1<<j))!=0)continue;
            V q=pose.p-Passage.Center[j];
            float r=Passage.Radius[j];
            if(M.Abs(q.z)>M.Max(3.5f,r*.194f)||q.x*q.x+q.y*q.y>r*r)continue;
            bellTime=0;bell=j;visited|=1<<j;
        }
    }
    // The current supplies trim only inside a corridor. An intentional
    // turn or climb immediately has authority, also in easy flight.
    void Guide(ref Input control,float dt){
        float z=pose.p.z;
        float dist=M.Abs(pose.p.x-Journey.Route(z));
        float target=0;
        if(assist&&z>25&&z<2271&&dist<84){
            float refTime=Passage.TimeAt(z);
            V center=Journey.Point(refTime);
            V normal=Journey.Point(refTime+.13f)-Journey.Point(refTime-.13f);
            float dif=pose.p.y-center.y;
            float face=M.Wrap(M.Atan(normal.x,normal.z)-pose.yaw);
            float manual=M.Max(M.Abs(control.bank),M.Max(M.Abs(control.climb),control.beat));
            target=M.S(81,40,dist)*M.S(87,37,M.Abs(dif))*M.S(1.269f,.65f,M.Abs(face))*M.S(2270,2220,z)*M.S(.616f,.097f,manual);
            float look=refTime+.236f;
            V f0=Journey.Point(look-.127f)-Journey.Point(look-.391f);
            V f1=Journey.Point(look+.391f)-Journey.Point(look+.127f);
            float velocity=normal.Len/.26f;
            float gain=M.Limit(pose.speed/M.Max(26,velocity),.53f,1.593f);
            float curvature=(M.Atan(f1.x,f1.z)-M.Atan(f0.x,f0.z))/.518f;
            float lateral=(pose.p.x-center.x)*M.Cos(pose.yaw);
            float correction=M.Atan(-1.416f*lateral,M.Max(21,velocity));
            lineRate=M.Limit(curvature*gain+3.86f*(face+correction),-1.182f,1.182f);
            lineRoll=M.Limit(lineRate*.92f,-.889f,.889f);
            V slope=Journey.Point(refTime+.471f)-Journey.Point(refTime+.112f);
            linePitch=M.Limit(M.Atan(slope.y,slope.Flat.Len)+M.Atan(-1.78f*dif,M.Max(24,velocity)),-1.02f,1.17f);
            lineSpeed=M.Limit(velocity,47,93);
        }
        guideMix=M.Damp(guideMix,target,target>guideMix?4.8f:17,dt);
        if(guideMix<.0004f)guideMix=0;
    }
    void GuardWings(float dt){
        leftGuard=rightGuard=0;
        Axes frame=pose.Axis;
        V forward=frame.f,side=frame.r;
        float ahead=M.Limit(pose.speed*.526f,11,54);
        for(int i=0;i<obstacles.Count;i++){
            Bound b=obstacles[i];
            V relative=b.c-pose.p;
            float r=b.r;
            if(M.Abs(relative.x)>r+ahead+20||M.Abs(relative.z)>r+ahead+20)continue;
            float t=M.Limit(relative.Dot(forward)/pose.speed,0,.512f),travel=t*pose.speed;
            V predicted=pose.p+forward*travel+side*(.494f*turnRate*travel*t);
            V diff=b.c-predicted;
            float x=diff.Dot(side);
            float gap=M.Abs(x)-r;
            if(gap>17||b.top<predicted.y-13||b.c.y>predicted.y+13)continue;
            float depth=diff.Dot(forward);
            if(depth< -r-11||depth>r+12)continue;
            float y=predicted.y+side.y*M.Limit(x,-13,13);
            float clear=M.Max(b.c.y-y,y-b.top);
            float fold=M.S(16.64f,5.89f,gap)*M.S(5.7f,1.7f,clear)*M.S(-r-11,-r-3,depth)*M.S(r+12,r+2,depth)*M.S(.514f,.314f,t);
            if(i>=landmarks)fold*=.82f;
            if(x<0)leftGuard=M.Max(leftGuard,fold);else rightGuard=M.Max(rightGuard,fold);
        }
        // Probe the two leading edges independently along the turn.
        for(int s=-1;s<=1;s+=2)for(int j=0;j<=3;j++){
            float t=.113f*j;
            float travel=pose.speed*t;
            V test=pose.p+forward*travel+side*(.5f*turnRate*t*travel+12.73f*s);
            float gap=test.y-ground.Floor(test);
            float fold=M.S(1.15f,-5.8f,gap);
            if(s<0)leftGuard=M.Max(leftGuard,fold);else rightGuard=M.Max(rightGuard,fold);
        }
    }
    void Stabilize(){
        if(calm<.0001f)return;
        V upright=V.Lerp(camera.axis.u,V.Y,calm);
        camera.axis=new Axes(camera.axis.f,upright);
        camera.fov=M.Lerp(camera.fov,60,calm);
    }
    public void Return(){
        if(mode==State.Perched||mode==State.Landing){Reset();return;}
        paused=help=false;mode=State.Landing;elapsed=0;veil=0;
        steering=false;orbit=tilt=0;
    }
    // Return from anywhere in the valley through a short veil of mist.
    // The final approach, flare, ground contact and wing fold are rendered
    // on the actual ledge. A second reset skips the arrival.
    void Landing(float dt){
        veil=M.S(0,.316f,elapsed)*M.S(.971f,.446f,elapsed);
        if(elapsed<.343f)return;
        float t=elapsed-.343f;
        if(t>3.264f){
            Reset();time=t+.4f;pose=Journey.At(.081f);camera=Journey.Shot(pose);
            pose.time=time;pose.phase=1.12f+time*2.1f;Stabilize();return;
        }
        float u=M.Sat(t/2.418f);
        float flight=1-u;
        float z=-3-56*flight*flight;
        float contact=M.S(1.758f,2.437f,t);
        Pose home=Journey.At(.081f);
        Pose landing=home;
        float clear=29*M.Pow(flight,1.537f);
        landing.p=new V(0,home.p.y+clear,z);
        landing.p.y=M.Max(landing.p.y,ground.Floor(landing.p)+1.82f+flight*4.4f);
        float settle=M.Window(2.29f,2.48f,2.526f,2.981f,t);
        landing.p.y-=.134f*settle;
        landing.flaring=M.Window(.42f,1.576f,2.456f,2.952f,t);
        landing.time=t+.4f;
        landing.pitch=M.Lerp(-.312f+.583f*M.S(.39f,1.776f,t),home.pitch,contact)-.037f*settle;
        landing.speed=47*flight;landing.wind=M.Sat(landing.speed/63);
        landing.perch=M.S(1.941f,3.112f,t);landing.squat=.91f*settle;
        landing.spread=0;landing.phase=M.Lerp(t*4.73f-1.227f,1.12f+landing.time*2.1f,M.S(2.276f,3.171f,t));landing.flap=.826f*M.Window(.04f,.936f,1.479f,2.162f,t);
        landing.bank=.058f*M.Sin(t*2.58f)*(1-contact);
        pose=landing;
        Camera start=Journey.Shot(home);
        float look=M.S(.678f,3.096f,t);
        V focus=landing.p.Up(1.72f);
        V initial=landing.p+new V(-5.61f,9.16f,-23.61f);
        camera.p=V.Lerp(initial,start.p+landing.p-home.p,look);
        camera.p.y=M.Max(camera.p.y,ground.Floor(camera.p)+3.14f);
        camera.axis=new Axes(V.Lerp((focus-camera.p).Unit,start.axis.f,look),V.Y);
        camera.fov=M.Lerp(56,start.fov,look);
        Stabilize();
    }
}