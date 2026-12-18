using System;
using System.Collections.Generic;

struct Input {
    public float bank,climb,drive,brake,beat,lookX,lookY;
    public bool Active{get{return M.Abs(bank)+M.Abs(climb)+drive+brake+beat>.12f;}}
}
sealed partial class Flight{
    public enum State{Perched,Leap,Guided,Free,Landing}
    public State mode;
    public Pose pose;
    public Camera camera;
    public float cinematic,elapsed,zoom;
    public bool paused,help;
    readonly Land ground;
    readonly List<Bound> obstacles=new List<Bound>();
    readonly List<Stone.Arch> spans;
    readonly List<Kingdom.Gate> gates;
    float time,camYaw,camPitch,camBank,orbit,tilt,turnRate,pitchRate,wingForce,flapTime,airTime,blocked;
    float skyFov,camBack,camRise,gameMix,extension=1,boomElevation;
    V priorRoot,priorRay,departureGaze;
    int landmarks,firstRock;
    float rockPitch;
    Camera from;
    Pose onLedge;
    bool steering;
    public Flight(Land terrain,Kingdom town,Stone gorge,Grove trees){
        ground=terrain;probe=new Wyrm(null,terrain);
        gates=town==null?new List<Kingdom.Gate>():town.gates;
        if(town!=null)obstacles.AddRange(town.solids);
        spans=gorge==null?new List<Stone.Arch>():gorge.arches;
        firstRock=obstacles.Count;
        if(gorge!=null)obstacles.AddRange(gorge.solids);
        landmarks=obstacles.Count;
        if(trees!=null){
            foreach(Instance plant in trees.trees)obstacles.Add(new Bound(plant.p,.643f*plant.size,plant.size*11.58f));
        }
        Reset();
    }
    public void Reset(){
        mode=State.Perched;time=elapsed=0;steering=false;
        visited=0;bell=-1;bellTime=20;veil=0;guideMix=releasePitch=0;
        throttle=brakes=0;wingPress=0;leftGuard=rightGuard=0;
        calm=comfort?1:0;frameLift=0;extraView=0;viewReserve=0;retreat=0;lastField=54;
        cinematic=0;pose=Journey.At(0);camera=Journey.Shot(pose);
        camYaw=camPitch=camBank=orbit=tilt=turnRate=pitchRate=wingForce=flapTime=airTime=blocked=0;
        skyFov=54;camBack=21;camRise=4.82f;gameMix=0;paused=help=false;extension=1;boomElevation=zoom=0;
    }
    public void TakeOff(){
        if(mode==State.Landing){Reset();}
        if(mode!=State.Perched)return;
        help=paused=false;mode=State.Leap;cinematic=2.41f;
        from=camera;onLedge=pose;elapsed=0;
    }
    public void Tour(){
        if(mode==State.Guided){Release();return;}
        Reset();mode=State.Guided;
    }
    void Release(){
        if(cinematic<3.98f){TakeFromPerch();return;}
        // Resolve the departing view into the moving chase boom. Keeping a
        // world-space start would leave the camera behind in a fast dive.
        V ray=pose.p-camera.p;
        from=camera;departureGaze=camera.axis.f*ray.Len-ray;
        priorRoot=pose.p;priorRay=camera.p-pose.p;
        boomElevation=M.Atan(priorRay.y,priorRay.Flat.Len);
        releasePitch=mode==State.Leap&&!assist?1:0;
        mode=State.Free;elapsed=0;skyFov=lastField=camera.fov;turnRate=pose.turn;
        throttle=brakes=0;wingPress=0;
        camRise=4.68f;camBack=M.Root(M.Max(1,ray.Len2-camRise*camRise));
        camYaw=M.Atan(ray.x,ray.z);
        camPitch=M.Atan(ray.y,ray.Flat.Len)+M.Atan(camRise,camBack);
        camBank=pose.bank*.29f;
        wingForce=pose.flap;flapTime=pose.phase;gameMix=0;
    }
    void TakeFromPerch(){
        if(cinematic<2.41f){mode=State.Perched;TakeOff();}else{mode=State.Leap;elapsed=1;}
    }
    public void Orbit(float yaw,float pitch){
        if(mode!=State.Free||paused)return;
        orbit=M.Wrap(orbit+yaw);tilt=M.Limit(tilt-pitch,-.977f,1.12f);steering=true;
    }
    public void Center(){steering=false;}
    public static Camera Blend(Camera a,Camera b,float k){
        Camera c=b;c.p=V.Lerp(a.p,b.p,k);c.fov=M.Lerp(a.fov,b.fov,k);
        c.axis=new Axes(V.Lerp(a.axis.f,b.axis.f,k),V.Lerp(a.axis.u,b.axis.u,k));return c;
    }
    public void Step(Input input,float dt){
        if(paused)return;
        time+=dt;elapsed+=dt;bellTime+=dt;noticeTime+=dt;
        calm=M.Damp(calm,comfort?1:0,7.2f,dt);
        if(mode==State.Landing){Landing(dt);return;}
        if(mode==State.Perched){
            float sway=.5f-.5f*M.Cos(elapsed*.31f);
            pose=Journey.At(.081f+1.68f*sway);
            camera=Journey.Shot(pose);
            pose.time=time;pose.phase=1.12f+time*2.1f;
            camera=CheckCamera(camera);
            Stabilize();
            return;
        }
        if(mode==State.Leap||mode==State.Guided){
            cinematic+=dt;
            pose=Journey.At(cinematic);
            camera=Journey.Shot(pose);
            if(mode==State.Leap){
                float progress=M.S(0,.53f,elapsed);
                pose.time=time;
                pose.pitch=M.Lerp(onLedge.pitch,pose.pitch,progress);
                pose.p=V.Lerp(onLedge.p,pose.p,progress);
                pose.squat*=progress;
                pose.flap*=progress;pose.spread*=progress;
                camera=Blend(from,camera,M.S(0,.86f,elapsed));
                if(cinematic>=4.3f&&input.Active||cinematic>=6.25f)Release();
            }else if(input.Active||cinematic>=Journey.Seconds)Release();
            Visit();
            Stabilize();
            return;
        }
        GuardWings(dt);
        rockPitch=ReadOutcrops();
        Guide(ref input,dt);
        throttle=M.Damp(throttle,input.drive,5.7f,dt);brakes=M.Damp(brakes,input.brake,7.8f,dt);
        wingPress=M.Max(0,wingPress-dt);
        if(input.beat>.42f)wingPress=.7f;
        input.beat=M.Max(input.beat,M.S(.022f,.27f,wingPress));
        input.drive=throttle;input.brake=brakes;
        float dtStep=dt;
        while(dtStep>.00001f){
            float step=M.Min(1/120f,dtStep);
            UpdateAir(input,step);dtStep-=step;
        }
        Follow(input,dt);
        Visit();
    }
    // Probe a curved path through the solid outcrops once per frame.
    // Climb over a buttress on a tight bank before a wing meets the wall.
    float ReadOutcrops(){
        float lift=-1.48f;
        V axis=new V(M.Sin(pose.yaw),0,M.Cos(pose.yaw)),side=V.Y.Cross(axis);
        float horizontal=pose.speed*M.Max(.52f,M.Cos(pose.pitch-.064f));
        for(int i=firstRock;i<landmarks;i++){
            Bound rock=obstacles[i];
            if(rock.r<2.69f||rock.top<pose.p.y-6||rock.c.y>pose.p.y+31)continue;
            V delta=rock.c-pose.p;
            if(M.Abs(delta.x)>166||M.Abs(delta.z)>166)continue;
            float along=delta.Dot(axis);
            if(along<0||along>rock.r+horizontal*1.34f)continue;
            float near=M.Max(1,along-rock.r-3.4f);
            float lateral=M.Abs(delta.Dot(side)-.44f*turnRate*along*along/horizontal)-rock.r;
            if(lateral>6.4f)continue;
            float weight=M.S(6.4f,1.7f,lateral)*M.S(1.34f,.67f,near/horizontal);
            float climb=M.Atan(rock.top+6.2f-pose.p.y,near);
            lift=M.Max(lift,M.Lerp(-1.48f,climb,weight));
        }
        return lift;
    }
    void UpdateAir(Input input,float dt){
        airTime+=dt;
        float radius=pose.p.Flat.Len;
        float home=M.S(7560,9320,radius);
        float aim=M.Wrap(M.Atan(-pose.p.x,-pose.p.z)-pose.yaw);
        if(home>0)input.bank=M.Lerp(input.bank,M.Limit(aim*1.45f,-1,1),home);
        float pitchCmd=input.climb*(input.climb>0?1.055f:1.173f);
        if(M.Abs(input.climb)>.09f||input.beat>.057f)releasePitch=0;
        float dip=M.S(272,153,pose.p.z)*M.S(21,81,pose.p.y)*releasePitch;
        pitchCmd=M.Lerp(pitchCmd,-.721f,dip);
        pitchCmd+=input.beat*.21f-.039f;
        pitchCmd=M.Lerp(pitchCmd,linePitch,guideMix);
        float speed=pose.speed;
        float goalBank=input.bank*(1.035f-.107f*input.brake)*(assist?.893f:1);
        goalBank=M.Lerp(goalBank,lineRoll,guideMix);
        float pitchNow=pose.pitch-.064f;
        pitchCmd=M.Lerp(pitchCmd,-.37f,M.S(2130,2650,pose.p.y));
        // Look ahead along the incoming arc. The dragon raises its nose before
        // contact and preserves momentum when skimming downhill.
        float lift=rockPitch,baseHeight=ground.Floor(pose.p);
        V ahead=new V(M.Sin(pose.yaw),0,M.Cos(pose.yaw));
        V right=V.Y.Cross(ahead);
        for(int i=1;i<=8;i++){
            float t=i*(.164f-.056f*M.S(.3f,1,M.Abs(pose.bank)));
            float len=t*speed*M.Max(.37f,M.Cos(pitchNow));
            V probe=pose.p+ahead*len+right*(len*t*turnRate*.43f);
            float y=ground.Floor(probe)+(assist?3.54f:3.14f);
            float angle=M.Atan(y-pose.p.y,len)-.083f*t;
            lift=M.Max(lift,angle);
        }
        float close=M.S(22,2.69f,pose.p.y-baseHeight);
        // When already approaching below a lintel, duck through with
        // clearance for the horns and the following camera. Ease out of
        // this limit as the tail clears. An approach from above stays free.
        foreach(Kingdom.Gate gate in gates){
            V offset=gate.p-pose.p;
            float forward=ahead.Dot(gate.ax.f);
            float distance=offset.Dot(gate.ax.f)*(forward<0?-1:1);
            if(distance>48||distance<-27||offset.y < -18.92f*gate.size)continue;
            float x=M.Abs(offset.Dot(gate.ax.r));
            float approach=M.Window(-25,-10,24,46,distance)*M.S(20,14,x/gate.size)*M.S(.22f,.68f,M.Abs(forward));
            float under=M.Limit(M.Atan(offset.y+18.8f*gate.size-7.33f,speed*.54f),-.29f,.46f);
            pitchCmd=M.Min(pitchCmd,M.Lerp(1.22f,under,approach));
        }
        // If a pass between two trunks or stones is too narrow, use a
        // short powered climb. A glancing touch leaves the pilot in control.
        lift=M.Max(lift,M.Lerp(-1.39f,1.2f,M.S(.09f,.78f,blocked)));
        pitchCmd=M.Max(pitchCmd,lift);
        pitchCmd=M.Max(pitchCmd,-1.14f+1.137f*close);
        pitchCmd=M.Limit(pitchCmd,-1.197f,1.24f);
        float response=lift>pitchNow+.21f?8.63f:4.87f;
        pitchRate=M.Damp(pitchRate,M.Limit((pitchCmd-pitchNow)*response,-1.81f,2.04f),8.65f,dt);
        pitchNow=M.Limit(pitchNow+pitchRate*dt,-1.2f,1.32f);
        float roll=M.Damp(pose.bank,goalBank,4.29f,dt);
        float turn=M.Sin(roll)*1.21f*(1+.43f*input.brake)*(1-.196f*M.S(67,103,speed));
        float target=M.Lerp(turn,lineRate,guideMix);
        turnRate=M.Damp(turnRate,target,7.66f,dt);
        pose.yaw=M.Wrap(pose.yaw+turnRate*dt);
        float powered=M.Max(input.beat,input.drive*(.93f-.47f*M.S(69,99,speed)));
        float glide=M.S(.14f,.82f,-pitchNow)*M.S(33,78,speed);
        powered*=1-.79f*glide;
        powered=M.Max(powered,M.S(.083f,.67f,pitchNow)*.93f);
        powered=M.Max(powered,M.S(33,15,speed)*.76f);
        powered=M.Max(powered,M.S(3.62f,2.4f,pose.p.y-baseHeight)*M.S(17,3,speed)*.56f);
        wingForce=M.Damp(wingForce,powered,powered>wingForce?5.93f:3.52f,dt);
        flapTime+=dt*(3.74f+1.213f*powered+.00577f*speed+.129f*M.Sin(time*1.878f));
        float load=M.Limit(pitchRate*.783f+.457f*M.Abs(turnRate),-.718f,1.21f);
        pose.load=M.Damp(pose.load,load,4.01f,dt);pose.nod=M.Damp(pose.nod,M.Limit(pitchRate,-1,1),4.714f,dt);
        pose.look=M.Damp(pose.look,M.Limit(target,-1,1),7.96f,dt);
        pose.tailTurn=M.Damp(pose.tailTurn,pose.turn,2.69f,dt);pose.turn=M.Damp(pose.turn,turnRate,5.21f,dt);
        pose.flaring=M.Damp(pose.flaring,.54f*brakes,4.19f,dt);
        float drive=14.64f+22.25f*input.drive+11.21f*wingForce;
        float drag=.00561f*speed*speed+.161f*M.Abs(roll)*speed*.31f;
        float acceleration=drive-drag-31.25f*M.Sin(pitchNow)-input.brake*45.33f;
        acceleration+=2.76f*wingForce*M.S(-.67f,.1f,-M.Cos(flapTime-.21f))-1.1f*wingForce;
        acceleration=M.Lerp(acceleration,(lineSpeed-speed)*2.57f,guideMix*(1-.84f*M.Max(input.drive,input.brake)));
        speed=M.Limit(speed+dt*acceleration,17.6f,109);
        V velocity=new Axes(pose.yaw,pitchNow,0).f*speed;
        V next=pose.p+velocity*dt;
        next.y+=dt*(.187f*M.Sin(time*1.78f)+1.238f*wingForce*M.Cos(flapTime-.21f));
        float floor=ground.Floor(next);
        float clearance=2.84f+M.Abs(roll)*1.04f+.43f*M.Abs(turnRate)+(assist?.419f:0);
        if(next.y<floor+clearance){
            // Against a near-vertical slope, spend the forward step climbing.
            // Snapping the entire altitude at once would launch us up a cliff.
            V advance=(next-pose.p).Flat;
            float budget=dt*speed,dy=floor+clearance-pose.p.y;
            if(dy>0&&dy*dy+advance.Len2>budget*budget*1.03f){
                float low=0,high=1;
                for(int j=0;j<7;j++){
                    float q=.5f*(low+high);
                    float rise=M.Max(ground.Floor(pose.p+advance*q)+clearance-pose.p.y,0);
                    if(rise*rise+advance.Len2*q*q>budget*budget)high=q;else low=q;
                }
                next=pose.p+advance*low;
                floor=ground.Floor(next);
                next.y+=M.Root(M.Max(0,budget*budget-advance.Len2*low*low));
                float slope=M.Atan(next.y-pose.p.y,advance.Len*low);
                pitchNow=M.Max(pitchNow,M.Min(M.Min(1.3f,pitchNow+dt*2.81f),slope));
            }
            next.y=M.Max(next.y,floor+clearance);
            if(pitchNow<0)pitchNow=M.Min(0,pitchNow+3.24f*dt);
            pitchRate=M.Max(pitchRate,0);
        }
        float expected=(next-pose.p).Dot(ahead);
        Separate(ref next);
        float progress=(next-pose.p).Dot(ahead);
        bool caught=expected>dt*speed*.17f&&progress<expected*.51f;
        blocked=M.Sat(blocked+dt*(caught?6.1f:-2.43f));
        pose.p=next;pose.speed=speed;pose.pitch=pitchNow+.064f;
        pose.time+=dt;pose.bank=roll;pose.phase=flapTime;pose.flap=wingForce;
        pose.wind=M.Sat(speed/71);
        pose.fold=M.Damp(pose.fold,M.S(-.13f,-1,pitchNow)*.81f+M.Abs(roll)*.077f+.06f*input.brake,3.87f,dt);
        pose.foldL=M.Damp(pose.foldL,leftGuard,leftGuard>pose.foldL?11.8f:3.24f,dt);
        pose.foldR=M.Damp(pose.foldR,rightGuard,rightGuard>pose.foldR?11.8f:3.24f,dt);
        pose.perch=pose.launch=pose.squat=0;
    }
    void Separate(ref V p){
        for(int i=0;i<obstacles.Count;i++){
            Bound b=obstacles[i];
            if(p.y>b.top+1.64f||p.y<b.c.y-2.91f)continue;
            float dx=p.x-b.c.x,dz=p.z-b.c.z,r=b.r+2.16f;
            if(M.Abs(dx)>r||M.Abs(dz)>r)continue;
            float dist=M.Root(dx*dx+dz*dz);
            if(dist>=r)continue;
            float sign=M.Sin(pose.yaw)*dz-M.Cos(pose.yaw)*dx>0?-1:1;
            // Slide across a roof or beneath a raised crossbeam instead of
            // jumping sideways the instant the head reaches its underside.
            float top=b.top+1.64f,bottom=b.c.y-2.91f,depth=r-dist;
            if(top-p.y<depth){p.y=top;continue;}
            if(p.y-bottom<depth&&bottom>ground.Floor(p)+2.75f){p.y=bottom;continue;}
            if(dist<.001f)continue;
            float edge=M.Max(0,1-M.Abs(dx/r)*.36f);
            p.x+=dx*(r-dist)/dist;p.z+=dz*(r-dist)/dist;
            pose.yaw+=sign*M.Min(.038f,(r-dist)*.15f*edge);
        }
        foreach(Stone.Arch s in spans){
            V q=p-s.p;
            // The arch is a curved tube. Its near and far faces also
            // constrain forward motion while the dragon turns on the river.
            float depth=q.Dot(s.ax.f);
            if(M.Abs(depth)>s.thick*1.62f+6||q.y<-2)continue;
            float x=q.Dot(s.ax.r),angle=M.Atan(x/s.radius,q.y/s.high);
            V center=s.ax.Local(s.radius*M.Sin(angle),s.high*M.Cos(angle),2.86f*M.Sin(angle*4.1f));
            V outwards=q-center;
            float reach=s.thick*(1.23f+.16f*M.S(.53f,1.57f,M.Abs(angle)))+2.21f;
            if(outwards.Len2<reach*reach)p+=outwards.Unit*(reach-outwards.Len);
        }
        p.y=M.Max(p.y,ground.Floor(p)+2.69f);
    }
    void Follow(Input control,float dt){
        float lean=M.S(19,98,pose.speed);
        gameMix=M.Min(1,gameMix+dt*1.12f);float k=M.Cub(gameMix);
        float anticipation=pose.turn*.037f+pose.look*.053f;
        float yawStep=M.Wrap(pose.yaw+anticipation-camYaw)*(1-(float)Math.Exp(-dt*M.Lerp(6.81f,5.96f,calm)));
        camYaw=M.Wrap(camYaw+M.Limit(yawStep,-1.52f*dt,1.52f*dt));
        float desiredPitch=(pose.pitch-.077f)*M.Lerp(.948f,.781f,calm);
        float pitchStep=M.Damp(camPitch,desiredPitch,M.Lerp(5.84f,4.69f,calm),dt)-camPitch;
        camPitch+=M.Limit(pitchStep,-1.94f*dt,1.94f*dt);
        camBank=M.Damp(camBank,pose.bank*.202f*(1-calm),5.861f,dt);
        camRise=M.Damp(camRise,4.98f+1.14f*M.Abs(pose.pitch)+.893f*M.Abs(pose.bank)+.763f*calm,3.68f,dt);
        float speedLift=M.S(46,101,pose.speed);
        float bent=M.S(.18f,.89f,M.Max(M.Abs(pose.bank),.73f*M.Abs(control.bank)));
        float shoulder=M.S(.08f,.891f,M.Abs(orbit));
        float boomTarget=M.Lerp(19.91f+3.943f*lean+2.03f*speedLift+bent*4.56f+brakes*1.62f,26.13f+bent*2.721f+brakes*1.282f,calm);
        camBack=M.Damp(camBack,boomTarget+zoom+shoulder*1.93f,4.28f*k,dt);
        skyFov=M.Damp(skyFov,M.Lerp(54.6f+5.41f*lean+2.61f*speedLift+1.913f*control.drive,60,calm),3.26f,dt);
        if(!steering&&M.Abs(control.lookX)+M.Abs(control.lookY)<.012f){
            orbit+=M.Limit(M.Damp(orbit,0,5.12f,dt)-orbit,-1.93f*dt,1.93f*dt);
            tilt+=M.Limit(M.Damp(tilt,0,5.7f,dt)-tilt,-2.16f*dt,2.16f*dt);
        }
        if(M.Abs(control.lookX)+M.Abs(control.lookY)>.01f){
            orbit=M.Wrap(orbit+dt*control.lookX*M.Lerp(1.867f,1.043f,calm));
            tilt=M.Limit(tilt+dt*control.lookY*M.Lerp(1.48f,.972f,calm),-1,1.19f);
        }
        float sideView=M.Cos(orbit);
        float pitchView=M.Limit(camPitch*sideView+tilt,-1.32f,1.32f);
        Axes boom=new Axes(camYaw+orbit,pitchView,camBank*.7f*k*sideView);
        Camera follow=new Camera();
        follow.p=pose.p-boom.f*camBack+boom.u*camRise;
        follow.p+=(boom.r*.051f*M.Sin(time*4.11f)+boom.u*(.065f*M.Sin(time*2.61f)-.093f*wingForce*M.Cos(pose.phase-.61f)))*k*(1-calm);
        V gaze=pose.p+boom.u*(1.48f+.33f*speedLift-.88f*bent)+pose.Axis.f*1.279f+
            boom.r*(pose.bank*1.318f+.719f*pose.look)*M.Lerp(1,.63f,calm);
        gaze=V.Lerp(pose.p+departureGaze,gaze,k);
        follow.axis=new Axes(gaze-follow.p,V.Lerp(from.axis.u,new Axes(camYaw+orbit,pitchView,camBank*sideView).u,k));
        follow.fov=skyFov;
        Reserve(ref follow,dt,k);
        Camera prev=camera;
        camera=CheckCamera(follow,dt);
        DampenView(prev,dt);
        Compose(dt,k);
    }
    // Sweep the boom against the ground and rigid landmarks. The mount
    // retracts promptly and eases back out after passing a parapet.
    Camera CheckCamera(Camera c,float dt=1f/60){
        float rise=0,length=1;
        V root=pose.p,ray=c.p-root;
        float len2=ray.Flat.Len2;
        if(mode==State.Free&&len2>1){
            for(int i=0;i<landmarks;i++){
                Bound b=obstacles[i];
                float radius=b.r+1.494f;
                if(M.Max(root.y,c.p.y)<b.c.y-1||M.Min(root.y,c.p.y)>b.top+.9f)continue;
                V diff=b.c-root;
                if(M.Abs(diff.x)>radius+M.Abs(ray.x)||M.Abs(diff.z)>radius+M.Abs(ray.z))continue;
                float projection=(ray.x*diff.x+ray.z*diff.z)/len2;
                float d2=M.Sq(diff.x-ray.x*projection)+M.Sq(diff.z-ray.z*projection);
                if(d2>=radius*radius)continue;
                float span=M.Root((radius*radius-d2)/len2);
                if(projection+span<0||projection-span>1)continue;
                // A thin suspended beam may pass between pilot and lens. Fade
                // the obstruction in the free-flight shader and keep tracking.
                if(b.c.y>ground.Floor(b.c)+7&&b.top-b.c.y<14)continue;
                float first=M.Max(.05f,projection-span),last=M.Min(1,projection+span);
                float y=root.y+first*ray.y,h=root.y+last*ray.y;
                if(M.Max(y,h)<b.c.y-1||M.Min(y,h)>b.top+.9f)continue;
                if(M.Max(.15f,first)*ray.Len<10&&b.top-y<3.25f&&first>.18f)
                    rise=M.Max(rise,(b.top+1.1f-y)/first);
                else length=M.Min(length,first-.032f);
            }
        }
        V gaze=c.p+c.axis.f*ray.Len;
        // The soft cutaway covers the brief crossing while the boom
        // eases in beside a wall. Keep enough room to see both shoulders.
        float goal=M.Max(.884f,length);
        extension=M.Max(extension-dt*1.284f,M.Damp(extension,goal,goal<extension?8.3f:3.93f,dt));
        c.p=root+ray*extension;
        c.p.y+=3.5f*(1-extension);
        V arm=c.p-root;
        float boomLength=arm.Len;
        V bearing=arm.Flat.Unit;
        float desired=M.Atan(arm.y+rise,arm.Flat.Len);
        float minimum=ClearAngle(root,bearing,boomLength);float required=minimum;
        if(mode==State.Free&&dt>.0001f){
            // Sweep a little way into the turn. Lift the boom before its end
            // would hit a steep wall, keeping the lens on a smooth arc.
            V movement=(root-priorRoot)/dt;
            V side=new V(bearing.z,0,-bearing.x);
            float yaw=M.Limit(-side.Dot(priorRay.Flat.Unit)/dt,-4,4);
            for(int k=1;k<=10;k++){
                float t=(k*.031f+k*k*.0031f);
                V pos=root+movement*t;
                float ceiling=root.y+pose.speed*t*.86f;
                pos.y=M.Min(ceiling,M.Max(pos.y,ground.Floor(pos)+3));
                V heading=bearing*M.Cos(yaw*t)+side*M.Sin(yaw*t);
                float obstacle=ClearAngle(pos,heading,boomLength);
                if(k<8&&M.Abs(yaw)>.82f){
                    V sweep=side*(1.45f+5.2f*t);
                    obstacle=M.Max(obstacle,ClearAngle(pos+sweep,heading,boomLength));
                    obstacle=M.Max(obstacle,ClearAngle(pos-sweep,heading,boomLength));
                }
                float headroom=.196f*M.S(-.08f,.43f,obstacle);
                required=M.Max(required,obstacle+headroom-1.23f*t);
            }
        }
        priorRoot=root;priorRay=ray;
        float demand=M.Max(desired,required);
        if(mode!=State.Free)boomElevation=demand;
        boomElevation+=M.Limit(demand-boomElevation,-dt*1.88f,dt*2.32f);
        boomElevation=M.Max(minimum,boomElevation);
        // Check the actual segment after the eased turn. The original
        // horizontal probe can miss the inner edge of a very steep ridge.
        float safe=M.Min(1.54f,boomElevation);
        if(mode==State.Free){
            for(int j=0;j<2;j++){
                float dx=M.Cos(safe)*boomLength;
                float next=safe;
                for(int l=1;l<=23;l++){
                    float x=dx*l/23;
                    float h=ground.Floor(root+bearing*x)+1.26f-root.y;
                    if(h>x*(float)Math.Tan(safe))next=M.Max(next,M.Atan(h,x));
                }
                if(next<=safe+.0004f)break;
                safe=M.Min(1.54f,next+.012f);
            }
            boomElevation=safe;
        }
        if(M.Abs(boomElevation-desired)>.0001f||extension<.999f||rise>0||c.p.y<ground.Floor(c.p)+1.5f){
            float elevation=M.Min(boomElevation,1.546f);
            c.p=root+bearing*(boomLength*M.Cos(elevation))+V.Y*(boomLength*M.Sin(elevation));
            c.p.y=M.Max(c.p.y,ground.Floor(c.p)+1.5f);
            V forward=gaze-c.p;
            c.axis=new Axes(forward,forward.Cross(c.axis.r));
            c.fov+=M.S(1,.52f,extension)*M.Lerp(8.7f,2.17f,calm);
        }
        return c;
    }
    float ClearAngle(V root,V bearing,float boomLength){
        float slope=-50;
        for(int i=1;i<=16;i++){
            float d=i*(boomLength/16);
            float y=ground.Floor(root+bearing*d)+1.82f-root.y;
            float near=M.Max(.1f,d-boomLength/16);
            float h=M.Root(M.Max(0,boomLength*boomLength-near*near));
            slope=M.Max(slope,y>0?M.Min(y/d,h/near):y/d);
        }
        return M.Atan(slope,1);
    }
}