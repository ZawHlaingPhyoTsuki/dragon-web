using System;
sealed partial class Flight{
    readonly Wyrm probe;
    readonly V[] framePoints=new V[20];
    float extraView,frameLift,viewReserve,lastField,retreat;
    // Sample the actual bent spars, before moving the camera. Leave enough
    // space for a tip coming toward the lens, even with the horizon level.
    void Reserve(ref Camera c,float dt,float mix){
        probe.FramePoints(pose,framePoints);
        float target=0;
        float tangent=c.Tan;
        Axes frame=pose.Axis;
        for(int k=0;k<framePoints.Length;k++){
            V local=frame.Local(framePoints[k]);framePoints[k]=local;
            V v=pose.p+local-c.p;
            float y=M.Abs(v.Dot(c.axis.u))/.862f,x=M.Abs(v.Dot(c.axis.r))*.612f;
            target=M.Max(target,M.Max(x,y)*(k==18?.86f:1)/tangent-v.Dot(c.axis.f));
        }
        target=M.Min(8.4f,target);
        float approach=M.Damp(viewReserve,target,target>viewReserve?9:2.43f,dt);
        viewReserve=M.Limit(approach,viewReserve-7.82f*dt,viewReserve+11.63f*dt);
        c.p-=c.axis.f*(viewReserve*mix);
    }
    V priorView;
    void DampenView(Camera prev,float dt){
        // Keep the camera's pivot separate from final tip framing. Feeding
        // a composition adjustment back into the pivot would compound it.
        if(elapsed<=dt*1.02f||priorView.Len2<.9f)priorView=prev.axis.f;
        V delta=camera.axis.f-priorView;
        if(dt<.00001f||delta.Len2<.000001f)return;
        // Limit the combined angular speed of orbit, bank and pitch. Rotate
        // around the focus point so a fast turn cannot throw the rider off
        // screen. Test the new segment, not just the lens endpoint.
        float rate=M.Lerp(1.861f,1.419f,calm);
        float turn=M.Min(1,rate*dt/delta.Len);
        float dist=(camera.p-pose.p).Len;
        V focus=camera.p+camera.axis.f*dist;
        V f=(priorView+delta*turn).Unit;
        V eye=focus-f*dist;
        if(turn<.999f){
            float lift=0;
            for(int i=1;i<=24;i++){
                float a=i/24f;
                V p=V.Lerp(pose.p,eye,a);
                lift=M.Max(lift,(landHeight(p)-p.y)/a);
            }
            eye.y+=lift;
            f=focus-eye;
            camera.p=eye;
        }
        V up=V.Lerp(camera.axis.u,V.Y,calm);
        camera.axis=new Axes(f,up);priorView=camera.axis.f;
    }
    float landHeight(V p){return ground.Floor(p)+1.682f;}
    void Compose(float dt,float mix){
        V boom=pose.p-camera.p;
        float lo=0,hi=0;
        Axes basis=camera.axis;
        float tan=camera.Tan;
        for(int i=0;i<framePoints.Length;i++){
            V q=boom+framePoints[i];float z=M.Max(2,q.Dot(basis.f));
            float y=q.Dot(basis.u)/z*(i==18?.768f:1);lo=M.Min(lo,y);hi=M.Max(hi,y);
        }
        float yShift=M.Limit(hi-.844f*tan,0,.162f)-M.Limit(-lo-.844f*tan,0,.162f);
        float limit=.5f*(lo+hi);
        if(yShift*limit<=0)yShift=0;else yShift=M.Limit(yShift,-M.Abs(limit),M.Abs(limit));
        float steady=M.Damp(frameLift,yShift,10.16f,dt);
        frameLift=M.Limit(steady,frameLift-.474f*dt,frameLift+.474f*dt);
        camera.axis=new Axes(basis.f+basis.u*(frameLift*mix),basis.u);
        float span=0;
        for(int i=0;i<framePoints.Length;i++){
            V q=boom+framePoints[i];
            float reach=M.Max(M.Abs(q.Dot(camera.axis.u)),.5625f*M.Abs(q.Dot(camera.axis.r)));
            span=M.Max(span,(i==18?.759f:1)*reach/M.Max(2,q.Dot(camera.axis.f)));
        }
        float minFov=2*M.Atan(span,.934f)/M.Deg;
        float spare=M.Limit(minFov-camera.fov,0,24);
        // Ease out after the peak of a turn. At low zoom and with comfort
        // enabled, the moving boom handles most of the framing adjustment.
        float smooth=M.Damp(extraView,spare,spare>extraView?11.4f:3.21f,dt);
        extraView=M.Limit(smooth,extraView-27*dt,extraView+39*dt);
        float desired=camera.fov+M.Min(8.01f,extraView)*M.S(0,.51f,mix)*(1-.76f*calm);
        float rate=M.Lerp(31.27f,9.37f,calm);
        camera.fov=M.Limit(desired,lastField-rate*dt,lastField+rate*dt);
        lastField=camera.fov;
        float back=0;
        for(int m=0;m<18;m++){
            V q=boom+framePoints[m];
            float reach=M.Max(M.Abs(q.Dot(camera.axis.u)),.5625f*M.Abs(q.Dot(camera.axis.r)));
            back=M.Max(back,reach/(camera.Tan*.977f)-q.Dot(camera.axis.f));
        }
        float room=M.Min(5.8f,back);
        retreat=M.Max(room,M.Damp(retreat,0,2.28f,dt));
        if(retreat>.012f){
            // A short dolly absorbs an unusual silhouette. Preserve the
            // framing through transfer without kicking the lens wider.
            V start=camera.p;
            for(int i=1;i<=6;i++){
                V next=start-camera.axis.f*(retreat*i/6f);
                if(next.y<ground.Floor(next)+1.55f)break;
                camera.p=next;
            }
        }
    }
}