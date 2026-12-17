using System;
using System.Collections.Generic;
using P=System.IntPtr;

// The river crown. A continuous deforming spine carries scale rows, fins, four
// articulated feet, a head rig and a saddle. The membrane is lofted between digits.
sealed partial class Wyrm{
    const int Scale=20,Scute=21,Web=22,Horn=23,Bronze=24,Cloth=25,Hide=26,Eye=27,Silk=28,Flight=29;
    static V HideBlue=V.Hex(0x224651),Dark=V.Hex(0x142633),Blue=V.Hex(0x367177),
       Jade=V.Hex(0x46938b),Aqua=V.Hex(0x74c1a1),Amber=V.Hex(0xcf702e),
       Gild=V.Hex(0xe9ae48),Ivory=V.Hex(0xffe3a1),Bone=V.Hex(0xbe884a),
       Red=V.Hex(0xc42617),Leather=V.Hex(0x512117),Black=V.Hex(0x140e18);
    Vertex[] v=new Vertex[150000];int[] ids=new int[610000];
    Batch batch;
    int nv,ni;
    Pose a;float t,rest,phase,beat,tuck,breath;
    V[] body=new V[111];float[] width=new float[111],height=new float[111];
    Axes[] axes=new Axes[111];
    Axes head;V skull;
    struct PathNode {
        public V p;public float radius,flat;
        public PathNode(V q,float r,float h=1){p=q;radius=r;flat=h;}
    }
    static V[][] circles;
    readonly Land ground;
    public Wyrm(Device d,Land land){
        ground=land;
        if(circles==null){
            circles=new V[45][];
            for(int i=3;i<45;i++){
                circles[i]=new V[i+1];for(int j=0;j<=i;j++){
                    float phi=M.Tau*j/i;circles[i][j]=new V(M.Sin(phi),M.Cos(phi),0);
                }
            }
        }
        if(d!=null)batch=new Batch(d,v,ids,true);
    }
    void Add(V p,V n,V color,int mat,float u,float w,float ao=1,float par=0,float x=0,float y=0){
        v[nv++]=new Vertex(p,n,color,mat,u,w,ao,par,x,y);
    }
    void Grid(int first,int cols,int rows){
        for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){
            int i=first+y*(cols+1)+x;
            ids[ni++]=i;ids[ni++]=i+cols+1;ids[ni++]=i+1;ids[ni++]=i+1;ids[ni++]=i+cols+1;ids[ni++]=i+cols+2;
        }
    }
    static V Bezier(V p,V q,V r,float t){return V.Lerp(V.Lerp(p,q,t),V.Lerp(q,r,t),t);}
    void Ell(V p,V radii,V col,int mat,int n=14,int rows=9){
        Ell(p,radii,new Axes(0,0,0),col,mat,n,rows);
    }
    void Ell(V p,V radii,Axes frame,V col,int mat,int n=14,int rows=9){
        int start=nv;
        V r=frame.r*radii.x,up=frame.u*radii.y,f=frame.f*radii.z;
        for(int j=0;j<=rows;j++){
            float w=(float)j/rows;
            float z=M.Sin((w-.5f)*M.Pi),radius=M.Cos((w-.5f)*M.Pi);
            for(int i=0;i<=n;i++){
                V cs=circles[n][i];float x=cs.x*radius,y=cs.y*radius;
                V normal=(frame.r*(x/radii.x)+frame.u*(y/radii.y)+frame.f*(z/radii.z)).Unit;
                Add(p+r*x+up*y+f*z,normal,col,mat,(float)i/n,w,.84f+.16f*y);
            }
        }
        Grid(start,n,rows);
    }
    void Arc(V p,V q,V r,float baseRadius,float middleRadius,float tipRadius,V col,V end,int mat,int segments=9,int sides=9,float flat=1){
        int start=nv;V side=V.Zero;
        for(int j=0;j<=segments;j++){
            float s=(float)j/segments;
            V center=Bezier(p,q,r,s);
            V along=V.Lerp(q-p,r-q,s).Unit;
            if(j==0)side=(M.Abs(along.y)>.85f?V.X:V.Y).Cross(along).Unit;
            V up=along.Cross(side).Unit;side=up.Cross(along);
            float rad=M.Lerp(M.Lerp(baseRadius,middleRadius,s),M.Lerp(middleRadius,tipRadius,s),s);
            float taper=(baseRadius-tipRadius)/M.Max(.03f,(r-p).Len);
            if(mat==Horn)rad*=1+.042f*M.Sin(s*46)*(1-s);
            V tint=V.Lerp(col,end,s);
            for(int i=0;i<=sides;i++){
                V cs=circles[sides][i];
                V n=side*cs.x+up*cs.y*flat;
                if(mat==Scale)Add(center+n*rad,(n+along*taper).Unit,tint,mat,(float)i/sides,s,.74f+.26f*M.S(0,.45f,s),2,(baseRadius+tipRadius)*M.Pi,(r-p).Len);
                else Add(center+n*rad,(n+along*taper).Unit,tint,mat,(float)i/sides,s,.74f+.26f*M.S(0,.45f,s));
            }
        }
        Grid(start,sides,segments);
    }
    void Spike(V p,V q,V r,float thick,V col,int mat=Horn){
        Arc(p,q,r,thick,thick*.52f,.002f,col,mat==Horn?Ivory:Gild,mat,7,8,.91f);
    }
    void Limb(V p,V q,float r0,float r1,V col,int mat){
        Arc(p,(p+q)*.5f,q,r0,(r0+r1)*.53f,r1,col,col,mat,4,10);
    }
    static float[,] profile={
        {-11.62f,.017f,.02f,-.28f},{-10.4f,.092f,.096f,-.23f},{-9,.145f,.17f,-.19f},{-7,.235f,.267f,-.22f},
        {-5.6f,.36f,.348f,-.27f},{-4.2f,.52f,.46f,-.25f},{-3.1f,.75f,.642f,-.13f},
        {-1.86f,1.031f,.837f,.018f},{-.65f,1.171f,.938f,.012f},{.48f,1.23f,1.061f,.03f},
        {1.35f,1.097f,.96f,.129f},{1.92f,.806f,.795f,.27f},{2.58f,.594f,.687f,.57f},
        {3.34f,.511f,.593f,.93f},{4.13f,.477f,.518f,1.22f},{4.78f,.59f,.59f,1.402f},{5.28f,.45f,.433f,1.38f}
    };
    float Spline(int i,float f,int k){
        int last=profile.GetLength(0)-1;
        return M.Herm(profile[i,k],profile[i+1,k],.5f*(profile[i+1,k]-profile[Math.Max(0,i-1),k]),.5f*(profile[Math.Min(i+2,last),k]-profile[i,k]),f);
    }
    // Smooth non-penetration around the resting ledge and through a low pull-up.
    static float Resolve(float error,float radius){
        if(error<-radius)return 0;
        if(error>radius)return error;
        return M.Sq(error+radius)/(.004f+4*radius);
    }
    void Spine(){
        Axes world=a.Axis;
        bool close=a.p.y-ground.Floor(a.p)<20;
        int seg=0;
        for(int j=0;j<=110;j++){
            float z=M.Lerp(-11.62f,5.28f,j/110f);
            while(seg<profile.GetLength(0)-2&&z>profile[seg+1,0])seg++;
            float s=(z-profile[seg,0])/(profile[seg+1,0]-profile[seg,0]);
            float h=Spline(seg,s,3),tail=M.S(-1,-11.5f,z),neck=M.S(1.5f,5,z);
            width[j]=Spline(seg,s,1)*(1+.014f*breath);
            height[j]=Spline(seg,s,2)*(1+.03f*breath);
            float drag=1-.53f*M.S(48,98,a.speed);
            float swim=drag*(.73f*M.Sin(t*2.34f+z*.529f)+.247f*M.Sin(t*3.84f+z*.693f+.17f));
            float slip=M.Lerp(a.turn,a.tailTurn,tail);
            float trail=.93f*a.bank+1.94f*slip;
            float x=tail*(swim-trail*(.51f+.49f*tail))+neck*(.41f*a.bank+.81f*a.look+.083f*M.Sin(t*2.34f));
            x=M.Lerp(x,tail*(3.71f+M.Sin(.6f*z+t*.62f)*.52f)-neck*1.02f*M.Cos(t*1.21f),rest);
            float y=h+tail*(.28f*swim+.42f*drag*M.Sin(t*1.74f+z*.526f)+.416f*beat*M.Sin(phase+z*.292f)
                +.923f*a.nod-.24f*M.Abs(a.bank))+.152f*neck*M.Sin(phase-.736f)*beat;
            y+=M.S(-.73f,3.26f,z)*(.14f*beat*M.Cos(phase-.48f)+.114f*a.nod);
            y+=tail*tail*.9f*a.flaring;
            y+=neck*(.17f*breath+.48f*rest-.39f*tuck-.45f*a.squat);
            y=M.Lerp(y,-1.59f+.06f*M.Sin(z*2)-z*.045f,rest*M.S(-2.2f,-6.5f,z));
            V center=new V(x,y,z+tail*rest*.94f+tail*x*x*.046f*(1-rest));
            if(close&&z<-2){
                V game=a.p+world.Local(center);
                float diff=ground.Floor(game)+height[j]+.07f-game.y;
                center.y+=M.Min(4.3f,Resolve(diff,.41f)/M.Max(.45f,world.u.y))*M.S(-2,-4.85f,z);
            }
            body[j]=center;
        }
        int start=nv;const int sides=38;
        for(int j=0;j<=110;j++){
            int lo=Math.Max(0,j-1),hi=Math.Min(110,j+1);
            Axes ax=axes[j]=new Axes(body[hi]-body[lo],V.Y);
            float slope=(width[lo]-width[hi])/(body[hi]-body[lo]).Len;
            for(int i=0;i<=sides;i++){
                V cs=circles[sides][i];
                float arch=1+.069f*M.S(.56f,1,cs.y);
                V n=ax.r*cs.x+ax.u*cs.y;
                V pt=body[j]+ax.r*(width[j]*cs.x)+ax.u*(height[j]*cs.y*arch);
                V tint=V.Lerp(HideBlue,Blue,.18f+.5f*cs.y+.15f*M.Cos(.78f*j));
                tint=V.Lerp(tint,Bone,M.S(-.52f,-.94f,cs.y));
                tint=V.Lerp(tint,Jade,.49f*M.S(.06f,-.15f,cs.y)*M.S(-.55f,-.26f,cs.y));
                Add(pt,(n+ax.f*slope).Unit,tint,Scale,i*1f/sides,j*.15364f,.87f+.1f*cs.y,1,width[j],cs.y);
            }
        }
        Grid(start,sides,110);
        // Distinct overlapping enamelled shield rows on both flanks.
        for(int j=6;j<109;j+=2){
            Axes ax=axes[j];float r=width[j],h=height[j];
            float factor=M.S(0,43,j);
            for(int side=-1;side<=1;side+=2){
                for(int k=0;k<2;k++){
                    float phi=(.55f+k*.61f)*side;
                    V dir=ax.r*M.Sin(phi)+ax.u*M.Cos(phi);
                    V center=body[j]+dir*(M.Lerp(h,r,k==0?.28f:.88f)*.963f);
                    V col=k==0?Blue:HideBlue;
                    Axes tilt=new Axes(ax.f-dir*.215f,dir);
                    Ell(center,new V(r*(.255f+.057f*k),r*.119f,.117f+.181f*factor),tilt,col,Scute,8,5);
                }
            }
            if((j<66||j>87)&&j>14){
                float size=(.127f+M.S(18,61,j)*.411f)*(.81f+.21f*M.Sin(j*4));
                if(j>88)size*=1.29f;
                V root=body[j]+ax.u*h*.98f;
                Arc(root,root+ax.u*size*.81f-ax.f*.092f,root+ax.u*size-ax.f*(size*.96f+.09f),size*.245f,size*.19f,.006f,
                    Dark,j%6==0?Ivory:Gild,Scute,6,7,1.48f);
            }
        }
        // Lobed tail vanes, with raised quills on each lobe.
        for(int s=-1;s<=1;s+=2){
            int first=nv;
            for(int j=0;j<=19;j++){
                float u=j/19f;
                int b=j;
                float w=(.937f+.28f*M.Abs(a.bank)+.327f*a.flaring-.29f*tuck)*M.Pow(M.Max(0,M.Sin(u*M.Pi)),.601f)*(.86f+.141f*M.Sin(u*M.Pi*5.16f));
                V edge=body[b]+axes[b].r*(s*(width[b]+w))+axes[b].u*(w*.56f)-axes[b].f*(w*1.86f);
                for(int k=0;k<=5;k++){
                    float v=k*.2f;
                    V p=V.Lerp(body[b],edge,v)+axes[b].u*(.093f*M.Sin(v*M.Pi)+v*v*w*(.183f*M.Sin(3.29f*t+u*4+s)+s*a.turn*.32f));
                    Add(p,axes[b].u,V.Lerp(Blue,Gild,M.S(.46f,1,v)),Flight,u,v,1,0);
                }
            }
            Grid(first,5,19);
            for(int j=1;j<=5;j++){
                V q=v[first+6*(j*3)+5].p;
                Arc(body[7+j*2],V.Lerp(body[7+j*2],q,.456f).Up(.14f),q,.029f,.024f,.003f,Dark,Gild,Scute,5,5);
            }
        }
        skull=body[108];
        head=new Axes(M.Lerp(.158f*a.bank+.299f*a.look+.053f*M.Sin(t*1.72f),-.432f*M.Cos(1.12f*t),rest),-.028f+rest*.056f+.043f*breath+.079f*a.nod-a.pitch*.086f,-a.bank*.72f);
    }
    V H(float x,float y,float z){return skull+head.Local(x,y,z);}
    void Face(){
        Mask(false);Mask(true);
        for(int side=-1;side<=1;side+=2){
            float s=side;
            Gaze(side);
            Spike(H(s*.52f,-.145f,.38f),H(.89f*s,-.093f,.082f),H(1.07f*s,.18f,-.792f),.207f,Blue,Scute);
            for(int j=0;j<4;j++){
                Spike(H(s*.481f,.17f-j*.106f,-.21f),H(.86f*s,.29f-.14f*j,-.58f),H((1.21f-.12f*j)*s,.62f-j*.23f,-1.28f-j*.136f),.18f,Dark,Scute);
            }
            // Branching, swept crown horns. The silhouette opens out around the hood.
            V horn=H(s*.45f,.44f,-.071f),bend=H(s*1.56f,.586f,-.838f),tip=H(s*1.58f,2.047f,-2.28f);
            Arc(horn,bend,tip,.221f,.147f,.005f,Bone,Ivory,Horn,25,12);
            V fork=Bezier(horn,bend,tip,.48f);
            Spike(fork,H(1.39f*s,1.38f,-.914f),H(1.27f*s,1.91f,-1.21f),.124f,Bone);
            fork=Bezier(horn,bend,tip,.688f);
            Spike(fork,H(1.92f*s,1.155f,-1.3f),H(2.244f*s,1.298f,-1.931f),.101f,Bone);
            Limb(Bezier(horn,bend,tip,.12f),Bezier(horn,bend,tip,.177f),.212f,.201f,Gild,Bronze);
            Spike(H(s*.38f,.022f,1.27f),H(s*1.28f,-.254f,1.602f),H(1.28f*s,-.842f,-.12f),.046f,Bone);
            // A pair of swept whiskers and a second comb along the jaw.
            Arc(H(s*.41f,-.028f,.849f),H(s*1.64f,-.312f,1.273f),H(s*1.39f,-.596f+.18f*breath,-.763f),.068f,.042f,.024f,Amber,Ivory,Horn,10,6);
            Arc(H(s*1.39f,-.596f+.18f*breath,-.763f),H(s*.846f,-.966f,-2.43f),H(s*(1.69f+.23f*M.Sin(4.67f*t)),-.66f+.28f*M.Cos(4.112f*t),-3.14f),.026f,.019f,.002f,Ivory,Gild,Horn,15,6);
            for(int j=0;j<6;j++){
                float taper=j/6f;V start=H(.533f*s,.358f-.122f*j,-.01f);
                Arc(start,H(.93f*s,.406f-.177f*j,-.64f),H(s*(1.298f+.21f*M.Cos(j)),.942f-.301f*j,-1.78f+.311f*taper),.152f,.204f,.002f,HideBlue,j%2==0?Gild:Amber,Flight,9,7,.514f);
            }
        }
        Spike(H(0,.467f,.18f),H(0,.947f,-.026f),H(0,1.124f,-.62f),.184f,Gild);
    }
    void Feet(int sign,bool rear){
        float s=sign,z=rear?-1.66f:1.67f;
        float stand=M.Max(rest*(1-.19f*a.squat),a.flaring*.95f);
        V hip=new V((rear?.78f:.646f)*s,-.131f,z);
        V knee=V.Lerp(new V((rear?1.135f:.94f)*s,-.69f,z-.77f),new V(s*1.22f,-.79f,z+(rear?.52f:-.31f)),stand);
        V ankle=V.Lerp(new V(.73f*s,-.844f,z-1.89f),new V(s*(rear?1.406f:.973f),-1.696f,z+(rear?-.811f:.36f)),stand);
        float hang=(1-stand)*(rear?1:.72f);
        ankle+=new V(.041f*s*(1-a.fold),.234f*tuck+.117f*beat*M.Sin(phase-(rear?1.67f:.78f))-.088f*s*a.bank,.173f*a.load-.248f*tuck)*hang;
        knee+=(ankle-hip)*(.046f*hang*M.Sin(phase-.28f)*beat);
        float b=rear?.576f:.419f;
        Ell(hip,new V(b,b*.861f,b*1.31f),HideBlue,Scale,12,9);
        Arc(hip,(hip+knee)*.5f+V.X*s*.093f,knee,b*.86f,b,b*.5f,Blue,Dark,Scale,8,12);
        Ell(knee,new V(b*.57f,b*.55f,b*.68f),Dark,Scute);
        Arc(knee,(knee+ankle)*.5f,ankle,b*.55f,b*.491f,.169f,HideBlue,Dark,Scale,9,10);
        Spike(knee,knee+new V(.09f*s,.072f,-.28f),knee+new V(.145f*s,.139f,-.58f),.081f,Bone);
        Ell(ankle,new V(.213f,.148f,.301f),HideBlue,Scale);
        for(int k=-1;k<=1;k++){
            V toe=ankle+new V(k*.135f,0,0);
            V talon=toe+new V(k*.124f,-.04f,M.Lerp(-.49f,.35f,stand));
            Limb(toe,talon,.092f,.057f,Dark,Scute);
            Spike(talon,talon+new V(k*.06f,.027f,M.Lerp(-.14f,.13f,stand)),talon+new V(k*.07f,-.151f,M.Lerp(-.2f,.212f,stand)),.066f,Ivory);
        }
    }
    // Wing coordinates are local to the scapula. Each digit is considered
    // independently so banking loads and wingtip washout remain visible.
    static readonly V[] lead={
        new V(.782f,.64f,1.23f),new V(3.82f,.63f,.31f),new V(7.15f,.82f,2.35f),
        new V(7.15f,.82f,2.35f),new V(7.15f,.82f,2.35f),new V(7.15f,.82f,2.35f),new V(7.15f,.82f,2.35f)};
    static readonly V[] trail={
        new V(.451f,.031f,-3.63f),new V(3.49f,.04f,-4.89f),new V(5.89f,.084f,-5.41f),
        new V(8.62f,.22f,-5.17f),new V(10.874f,.36f,-4.23f),new V(12.62f,.57f,-2.15f),new V(13.55f,.789f,.542f)};
    struct WingJoint{public V ca,sa;public float folded,draw,tipLag,compress;}
    readonly WingJoint[] joints=new WingJoint[3];
    void SetWing(int s,float correction){
        float flare=a.spread;
        float gust=.039f*M.Sin(t*2.13f+.337f*s)+.024f*M.Sin(t*3.452f+.68f*s);
        float air=M.S(31,93,a.speed);
        float draw=s<0?a.foldL:a.foldR;
        float angle=phase+.231f*M.Sin(phase-M.Pi)+.043f*s*a.turn;
        float recovery=M.S(-.44f,.88f,M.Cos(angle-.39f))*beat;
        float baseAngle=.137f+gust-.08f*tuck+.134f*a.load+.085f*air;
        float elbow=baseAngle+beat*.837f*M.Sin(angle-.094f)+s*a.bank*.133f;
        float wrist=-.087f+gust*1.3f+beat*.98f*M.Sin(angle-.556f)-.21f*tuck+.087f*a.load+s*a.turn*.128f;
        float finger=-.152f+.069f*M.Sin(1.74f*t-.78f+s*.286f)+beat*(1.093f-.123f*air)*M.Sin(angle-1.168f)+.198f*tuck+.115f*a.load;
        wrist+=recovery*.089f+draw*.338f;
        finger+=s*(a.bank*.091f-.084f*a.turn)-.251f*recovery+draw*.394f;
        float folded=rest*(1-.81f*flare);
        elbow=M.Lerp(elbow,.35f+.04f*breath,folded);
        wrist=M.Lerp(wrist,.74f+.042f*breath,folded);
        finger=M.Lerp(finger,-.71f+.066f*breath,folded);
        // Distribute lift across the shoulder, carpus and distal rays.
        elbow+=correction*.84f;
        wrist+=correction;
        finger+=correction*1.106f;
        joints[1+s]=new WingJoint{
            ca=new V(M.Cos(elbow),M.Cos(wrist),M.Cos(finger)),
            sa=new V(M.Sin(elbow),M.Sin(wrist),M.Sin(finger)),folded=folded,draw=draw,tipLag=recovery
        };
    }
    void FitWing(int s,Axes frame,bool close){
        SetWing(s,0);
        if(!close)return;
        float delta=0;
        for(int step=0;step<4;step++){
            float adjust=0;
            for(int j=1;j<=6;j++){
                for(int k=0;k<=2;k++){
                    if(k==0&&j>2)continue;
                    V digit=Digit(j,k*.5f,s);
                    V p=a.p+frame.Local(digit);
                    float diff=ground.Floor(p)+.78f-p.y;
                    float radius=(step==0?.63f:.12f);
                    if(diff<=-radius)continue;
                    float lever=M.Max(2,(M.Abs(digit.x)-.68f)*frame.u.y-s*frame.r.y*digit.y);
                    float arc=Resolve(diff,radius)/lever;
                    adjust=M.Max(adjust,arc);
                }
            }
            if(adjust<.0001f)return;
            delta=M.Min(1.47f,delta+adjust*.92f);
            SetWing(s,delta);
        }
        // A rising wing may still meet a nearly vertical face, especially
        // during a rolled climb. Test the bent distal rays in world space.
        for(int k=0;k<6;k++){
            float closeBy=0;
            for(int j=1;j<=6;j++)for(int b=0;b<=2;b++){
                V p=a.p+frame.Local(Digit(j,b*.5f,s));
                closeBy=M.Max(closeBy,ground.Floor(p)+.42f-p.y);
            }
            if(closeBy<=.001f)break;
            joints[1+s].compress=M.Min(.93f,joints[1+s].compress+.084f+.065f*closeBy);
        }
    }
    V Fold(V p,float q,int s){
        float x=p.x,y=p.y,z=p.z;
        WingJoint joint=joints[s+1];float folded=joint.folded;
        float A=M.Limit(x-.78f,0,3.04f),B=M.Limit(x-3.82f,0,3.33f),C=M.Max(0,x-7.15f);
        float span=NSpan(x);
        float outX=.78f+A*joint.ca.x+B*joint.ca.y+C*joint.ca.z;
        y+=A*joint.sa.x+B*joint.sa.y+C*joint.sa.z;
        y+=q*(.37f*M.Sin(t*2.48f-1.2f*x*.24f)-.39f)+beat*.73f*M.Cos(phase-x*.138f)*q;
        float tension=beat*M.Cos(phase-.37f-x*.088f);
        y+=M.Sin(q*M.Pi)*(.47f+.16f*a.load-.151f*tension)*(1-.44f*span)+span*span*(.34f+.19f*a.wind);
        y+=q*span*(s*a.turn*.347f+a.load*.387f-.118f*M.Sin(t*4.72f-span*4.2f));
        y+=M.Sin(x*1.42f-t*6.17f+q*3)*q*q*.072f;
        float sweep=M.Min(1.453f,folded*.91f+tuck*1.31f+.33f*joint.tipLag*span+joint.draw*1.22f);
        sweep+=M.Max(0,s*a.turn)*.207f*(1-folded);
        float open=M.S(.5f,8,x);
        float bend=sweep*open;
        float newX=.78f+(outX-.78f)*M.Cos(bend)+M.Min(0,z)*M.Sin(.34f*bend)*.52f*open;
        z-=M.Sin(bend)*(outX-.78f)*.915f;
        newX=M.Lerp(newX,(.78f+M.Min(x,3.82f)*.438f+M.Max(x-3.82f,0)*.15f),folded*.69f);
        y=M.Lerp(y,y*.66f+.463f*open,folded);
        z-=folded*open*.74f;
        y-=tuck*M.S(3,9,x)*1.211f;
        V result=new V(s*newX,y,z);
        if(joint.compress>.0001f){
            float k=joint.compress;
            result=V.Lerp(result,new V(s*.914f,.863f,.936f),k);
            result.y+=span*.61f*k;
        }
        return result;
    }
    float NSpan(float x){return M.Sat((x-.78f)/12.77f);}
    V Digit(float u,float q,int s){
        float w=M.Limit(u,0,6);int k=Math.Min(5,(int)w);float f=w-k;
        V front=V.Lerp(lead[k],lead[k+1],f),rear=V.Lerp(trail[k],trail[k+1],f);
        float arch=M.Sin(f*M.Pi);
        Ruffle(ref rear,k,f,arch);
        V p=V.Lerp(front,rear,q);
        p.z+=M.Sin(M.Pi*q)*(.175f+.45f*M.S(3,6,u));
        p.y+=arch*M.Sin(q*M.Pi*.81f)*(.297f-.085f*M.S(1,4,w))*(1+beat*.47f*M.Cos(phase));
        p.x+=.22f*M.Sin(q*M.Pi)*M.S(1,5,u);
        return Fold(p,q,s);
    }
    void Ruffle(ref V edge,int k,float f,float arc){
        float offset=arc*(.695f+.065f*k)+.078f*M.Sin(f*25.132f)*arc+.052f*M.Sin(f*51.4f)*arc;
        edge.z+=offset*(k==5?.42f:1);
        edge.x-=offset*(.14f+.146f*k);
        edge.y+=.31f*arc+.06f*M.Sin(f*16f-t*6.67f)*arc;
    }
    V[] membrane=new V[200*41];
    void Wing(int s){
        const int nr=32,nc=6*24;
        int first=nv;
        for(int j=0;j<=nr;j++)for(int i=0;i<=nc;i++){
            float q=(float)j/nr,u=i/24f;
            membrane[i+j*(nc+1)]=Digit(u,q,s);
        }
        for(int j=0;j<=nr;j++)for(int i=0;i<=nc;i++){
            int k=i+j*(nc+1);float q=(float)j/nr,u=i/24f;
            V p=membrane[k];
            V dx=membrane[k+(i<nc?1:0)]-membrane[k-(i>0?1:0)];
            V dz=membrane[k+(j<nr?nc+1:0)]-membrane[k-(j>0?nc+1:0)];
            V normal=dx.Cross(dz)*s;
            normal=normal.Len2<1e-9f?V.Y:normal.Unit;
            float chord=M.Sat((u+q*.162f)/6);
            float root=M.S(.16f,1.38f,u);
            Add(p,normal,Blue,Web,u,q,.66f+.34f*root,chord,tuck,s);
        }
        Grid(first,nc,nr);
        // The muscular leading edge is composed of humerus, forearm, and metacarpal.
        V shoulder=Digit(0,0,s),elbow=Digit(1,0,s),wrist=Digit(2,0,s);
        Ell(shoulder,new V(.611f,.514f,.842f),HideBlue,Scale,18,12);
        for(int k=0;k<=1;k++){
            for(int j=0;j<8;j++){
                float f=j/8f,g=(j+1)/8f;
                float b=k==0?.511f:.269f,e=k==0?.239f:.178f;
                V l=Digit(k+f,0,s),r=Digit(k+g,0,s);
                float size=M.Lerp(b,e,f)+.073f*M.Sin(M.Pi*f);
                Arc(l,V.Lerp(l,r,.5f),r,size,size,M.Lerp(b,e,g)+.073f*M.Sin(M.Pi*g),Blue,HideBlue,Scale,2,12,.839f);
                V rear=l+new V(.121f*s,.043f,-.746f)*(1-.35f*k);
                Spike(l.Up(size*.63f),V.Lerp(l,rear,.53f).Up(size*.93f),rear.Up(size*.55f),size*.454f,Blue,Scute);
            }
        }
        Ell(elbow,new V(.281f,.284f,.323f),Dark,Scute);
        V thumb=wrist+new V(.127f*s,.18f,.383f);
        Ell(wrist,new V(.287f,.23f,.351f),new Axes(0,-.467f,0),HideBlue,Scale,18,13);
        Arc(wrist,thumb,thumb+new V(.223f*s,.079f,.063f),.237f,.222f,.082f,Blue,Dark,Scute,9,11);
        Spike(thumb,thumb+new V(.14f*s,.54f,.547f),thumb+new V(.554f*s,.767f,.619f),.145f,Bone);
        for(int k=-1;k<=1;k++){
            V p=wrist+new V(s*.12f*k,.194f,.161f);
            V q=Digit(k+4,.168f,s);
            Arc(p,V.Lerp(p,q,.42f).Up(.199f),q.Up(.028f),.101f,.091f,.006f,Dark,Gild,Scute,8,8);
        }
        for(int j=0;j<7;j++){
            float u=.08f+j*.135f;
            V root=Digit(1+u,0,s).Up(.14f);
            V tip=root+new V(s*.36f,.173f,-.543f);
            Arc(root,V.Lerp(root,tip,.49f).Up(.15f),tip,.138f,.103f,.004f,Blue,j%3==0?Bone:Jade,Scute,6,7);
        }
        Spike(elbow,elbow+new V(.137f*s,.353f,.347f),elbow+new V(.26f*s,.43f,.653f),.125f,Gild);
        for(int i=1;i<=6;i++){
            int start=nv;
            for(int j=0;j<=nr;j++){
                float q=j/(float)nr;V c=Digit(i,q,s);
                Axes ax=new Axes(Digit(i,q+.002f,s)-Digit(i,q-.002f,s),V.Y);
                float r=(i==6?.195f:i==1?.14f:.123f)*(1-.888f*q);
                V col=V.Lerp(i==6?Blue:Dark,i==6?Gild:Bone,M.S(.46f,1,q));
                for(int k=0;k<=10;k++){
                    V circle=circles[10][k];V n=ax.r*circle.x+ax.u*circle.y;
                    Add(c+n*r,n,col,Scute,k*.1f,q,.93f);
                }
            }
            Grid(start,10,nr);
            V tip=Digit(i,1,s),last=Digit(i,.94f,s);
            Spike(tip,tip+(tip-last)*.57f,tip+(tip-last)*1.073f+V.Y*.092f,.033f,Bone);
        }
        Pinions(s);
        // Patagial border.
        for(int k=0;k<nc;k++){
            V p=membrane[k+nr*(nc+1)],q=membrane[k+1+nr*(nc+1)];
            Arc(p,(p+q)*.5f,q,.026f,.025f,.022f,Dark,Blue,Scute,1,4);
        }
    }
    void Cloak(V collar){
        int start=nv;
        const int nx=21,ny=32;
        float lean=1-rest;
        for(int j=0;j<=ny;j++){
            float u=j/(float)ny;
            for(int i=0;i<=nx;i++){
                float w=i/(float)nx,x=w*2-1;
                float flow=M.Sin(t*8.2f-u*7+x)*.117f+M.Sin(t*4.62f-u*4.1f)*.089f;
                V p=collar+new V(x*(.275f+.265f*u)+M.Sin(u*4-t*5)*u*.196f-a.bank*u*.59f,
                    -u*(.89f-.62f*lean)+u*flow+.065f*M.Cos(x*11+u*4.6f-t*4.1f)-x*x*.14f,
                    -u*(1.34f+.74f*lean+.07f*M.Cos(x*22))+.059f*M.Sin(w*20));
                V col=V.Lerp(Red,V.Hex(0xf33a14),w);
                if(i==0||i==nx||j==ny-1)col=Gild;
                Add(p,new V(.34f*M.Sin(w*19+u*5-t*4),1,-.32f-rest).Unit,col,Cloth,w,u,.89f);
            }
        }
        Grid(start,nx,ny);
        for(int s=-1;s<=1;s+=2){
            start=nv;
            for(int j=0;j<=47;j++){
                float u=j/47f;
                V c=collar+new V(s*(.173f+u*.36f)+.27f*u*M.Sin(u*7-t*6+s)-a.bank*u*1.3f,
                    u*(.442f*M.Sin(8*u-t*7+s)+.12f*M.Sin(14*u-t*6)-rest*.45f),-u*(3.08f+s*.64f));
                V d=new V(M.Cos(u*8-t*5),M.Sin(u*8-t*5),0)*(.055f-.021f*u);
                Add(c+d,V.Y,Red,Silk,0,u);Add(c-d,V.Y,Amber,Silk,1,u);
            }
            Grid(start,1,47);
        }
    }
    void Rider(){
        V saddle=new V(0,1.021f,.076f);
        Ell(saddle,new V(.651f,.195f,.78f),Leather,Hide,18,9);
        Ell(saddle.Up(.079f)-V.Z*.403f,new V(.55f,.228f,.404f),Bone,Bronze);
        V seat=saddle.Up(.207f);
        float hunch=.21f+.277f*tuck+.092f*M.Cos(phase)*beat+.1f*a.squat;
        V collar=seat+new V(-a.bank*.173f,.693f-hunch*.25f,hunch);
        Ell((seat+collar)*.5f,new V(.293f,.444f,.23f),new Axes(0,-hunch,0),V.Hex(0x551f25),Cloth,18,13);
        Ell(collar,new V(.379f,.154f,.249f),Red,Cloth);
        Ell(collar.Up(.121f),new V(.224f,.066f,.219f),Ivory,Cloth);
        Ell(collar+new V(0,.287f,.051f),new V(.202f,.244f,.22f),Black,Hide,18,12);
        Ell(collar+new V(0,.303f,-.008f),new V(.237f,.286f,.24f),V.Hex(0x382638),Cloth,21,15);
        Arc(collar+new V(-.192f,.174f,-.028f),collar+new V(0,.031f,-.426f),collar+new V(.192f,.174f,-.028f),.046f,.083f,.046f,Red,Amber,Cloth,14,7);
        Arc(collar+new V(0,.119f,-.198f),collar+new V(0,.372f,-.33f),collar+new V(0,.563f,-.074f),.008f,.012f,.008f,Gild,Bone,Bronze,14,5);
        Spike(collar.Up(.504f),collar.Up(.61f)-V.Z*.084f,collar.Up(.512f)-V.Z*.314f,.092f,Dark,Hide);
        for(int s=-1;s<=1;s+=2){
            V arm=collar+new V(s*.277f,-.047f,0),elbow=arm+new V(s*.115f,-.27f,.062f),hand=elbow+new V(-s*.064f,-.033f,.407f);
            Limb(arm,elbow,.134f,.1f,Red,Cloth);Limb(elbow,hand,.111f,.073f,Leather,Hide);
            Ell(hand,new V(.08f,.086f,.12f),Black,Hide);
            V knee=seat+new V(.716f*s,-.302f,.216f),boot=knee+new V(s*.218f,-.431f,-.164f);
            Limb(seat+V.X*s*.139f,knee,.174f,.13f,Black,Hide);
            Limb(knee,boot,.151f,.102f,Leather,Hide);
            Ell(boot,new V(.119f,.112f,.223f),Black,Hide);
            Arc(hand,hand+new V(s*.19f,-.231f,.938f),H(s*.492f,-.212f,-.12f),.019f,.024f,.022f,Bone,Leather,Hide,22,5);
            Arc(new V(.39f*s,1.13f,-.49f),new V(1.82f*s,.474f,-.49f),new V(.879f*s,-.74f,-.49f),.08f,.084f,.076f,Leather,Bone,Hide,17,8);
        }
        Cloak(collar-V.Z*.183f);
    }
    public V Tip(int side){return Digit(6,1,side);}
    public void FramePoints(Pose pose,V[] points){
        PoseRig(pose);
        int k=0;
        for(int s=-1;s<=1;s+=2){
            points[k++]=Digit(1,0,s);points[k++]=Digit(2,0,s);
            points[k++]=Digit(6,.5f,s);
            for(int i=1;i<=6;i++)points[k++]=Digit(i,1,s);
        }
        points[k++]=new V(-1.8f*pose.tailTurn,-.2f,-11.58f);
        points[k++]=new V(0,1.41f,6.41f);
    }
    internal void PoseRig(Pose pose){
        a=pose;t=a.time;rest=a.perch;phase=a.phase;beat=a.flap;tuck=a.fold;
        breath=.74f*M.Sin(t*2.2f)+.26f*M.Sin(t*1.437f+.667f);
        bool close=a.p.y-ground.Floor(a.p)<54;
        FitWing(-1,a.Axis,close);FitWing(1,a.Axis,close);
    }
    public V Clearance(Pose pose,Land land){
        PoseRig(pose);
        Axes ax=pose.Axis;
        V min=new V(500,500,500);
        for(int s=-1;s<=1;s+=2){
            float gap=500;
            for(int j=0;j<=6;j++)for(int k=0;k<=8;k++){
                V p=pose.p+ax.Local(Digit(j,k*.125f,s));gap=M.Min(gap,p.y-land.Floor(p));
            }
            if(s<0)min.x=gap;else min.y=gap;
        }
        nv=ni=0;Spine();
        for(int k=0;k<=110;k+=2){
            V p=pose.p+ax.Local(body[k]);min.z=M.Min(min.z,p.y-land.Floor(p)-height[k]);
        }
        return min;
    }
    public void Animate(Device d,Pose pose){
        PoseRig(pose);
        nv=ni=0;
        Spine();Face();Regalia();
        for(int s=-1;s<=1;s+=2){Feet(s,true);Feet(s,false);Wing(s);}
        Rider();
        batch.Update(d,v,nv,ids,ni);
    }
    public void Draw(Device d){batch.Draw(d);}
}