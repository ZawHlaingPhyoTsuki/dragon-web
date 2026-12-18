using System;
struct Pose {
    public V p;
    public float yaw,pitch,bank,time,speed,flap,phase,fold,perch,squat,wind,launch,spread;
    public float turn,tailTurn,nod,look,load,foldL,foldR,flaring;
    public Axes Axis{get{return new Axes(yaw,pitch,bank);}}
}
struct Camera {
    public V p; public Axes axis; public float fov;
    public float Tan{get{return (float)Math.Tan(.5f*fov*M.Deg);}}
    public bool Sees(V center,float radius){
        V diff=center-p;float z=diff.Dot(axis.f);
        if(z<-radius)return false;
        float h=Tan;
        return M.Abs(diff.Dot(axis.u))<=z*h+radius*1.45f&&M.Abs(diff.Dot(axis.r))<=z*h*1.778f+radius*1.75f;
    }
}
static class Journey{
    public const int Seconds=43,Count=Seconds*60;
    // Hand-authored horizontal course with a continuous slope at every junction.
    static float[,] course={
        {-800,-80,0},{0,0,0},{96,0,0},{275,-29,-.13f},{437,-21,.24f},{602,34,.26f},
        {679,37,-.25f},{784,-19,-.39f},{832,-25,.18f},{957,34,.21f},
        {1030,28,-.34f},{1135,-28,-.23f},{1195,-28,.24f},{1300,18,.29f},
        {1363,22,-.18f},{1476,-30,-.45f},{1590,-60,0},{1840,57,.66f},
        {2120,208,.32f},{2610,221,-.36f},{3820,-250,0},{5500,-46,.15f},{9000,600,0}
    };
    // Time, northing, speed along the course, altitude of the sternum, climb rate.
    static float[,] flight={
        {0,-3,0,199.25f,0},{2.55f,-3,0,199.25f,0},{3,-2,7,198.72f,-1},
        {3.72f,10,24,206.3f,8.5f},{4.38f,29,33,208,0},
        {5.4f,70,45,185,-37},{6.8f,140,55,116,-59},{8,212,64,47,-48},
        {8.95f,277,72,15,-16},{9.65f,328,73,10.4f,-.32f},
        {11.55f,463,69,9.4f,-.41f},{13.48f,593,65,9.2f,1.2f},
        {14.6f,665,63,12.2f,1.1f},{16.34f,764,55,10.7f,-.84f},{17.64f,838,60,12.2f,1.2f},
        {19.7f,962,61,10,-3.2f},{21.6f,1076,59,8,2.5f},
        {23.25f,1170,59,16,1},{24.86f,1267,61,10,-.7f},
        {26.6f,1371,58,19,12},{27.9f,1445,55,47,33},
        {29.65f,1535,48,131,59},{31.7f,1626,41,275,76},
        {33.65f,1708,46,417,67},{35.6f,1808,55,533,52},
        {37.8f,1934,60,619,25},{40.4f,2099,65,655,6.4f},{43.4f,2303,68,665,0}
    };
    static float Curve(float[,] data,float x,int col){
        int i=0,n=data.GetLength(0)-1;
        while(i<n-1&&x>data[i+1,0])i++;
        float h=data[i+1,0]-data[i,0],s=M.Sat((x-data[i,0])/h);
        return M.Herm(data[i,col],data[i+1,col],h*data[i,col+1],h*data[i+1,col+1],s);
    }
    public static float Route(float z){return Curve(course,z,1);}
    public static float Slope(float z){return (Route(z+1)-Route(z-1))*.5f;}
    public static V Point(float t){
        float z=Curve(flight,t,1);return new V(Route(z),Curve(flight,t,3),z);
    }
    static float Heading(float t){return M.Atan(Slope(Point(t).z),1);}
    public static Pose At(float t){
        Pose a=new Pose();a.time=t;a.p=Point(t);
        V vel=(Point(t+.075f)-Point(t-.075f))/.15f;
        a.speed=vel.Len;a.yaw=Heading(t);
        V arc=Point(t+.306f)-Point(t-.306f);
        float angle=M.Atan(arc.y,M.Max(2,arc.Flat.Len));
        a.pitch=angle*M.S(2.94f,3.82f,t)*.92f+.065f+.045f*M.Sin(t*2.1f)*M.S(4,2,t);
        a.bank=M.Limit((Heading(t+.57f)-Heading(t-.57f))*1.17f,-.87f,.87f)-.12f*M.Sin((t-36)*1.1f)*M.Window(34,36,41,44,t);
        a.bank+=.075f*M.Sin(2*t)*M.Window(4,6,8,9,t);
        a.perch=M.S(3.75f,3.05f,t);a.squat=M.Window(2.2f,3.01f,3.04f,3.52f,t);
        a.fold=M.Window(4.26f,5.84f,7.62f,9.22f,t)*.83f;
        a.flap=M.Max(M.Window(2.34f,3.15f,4.04f,4.83f,t),M.Max(M.Window(12.1f,12.64f,13.4f,14.03f,t),M.Window(26.42f,27.65f,35.72f,37.89f,t)));
        a.flap+=M.Window(21.15f,21.84f,22.4f,23.36f,t)*.68f+M.Window(38.1f,38.8f,40.13f,41,t)*.38f;
        // A full impulse to clear the lip, two smaller strokes in the woods
        // and slower, deeper pumps as the animal spends kinetic energy on lift.
        a.phase=(t-3.05f)*4.67f+1.49f+.22f*M.Sin(t*1.59f)+.199f*M.Sin((t-3)*.861f)
            +.47f*M.Sin(t*.43f)*a.flap+.74f*M.S(27.1f,31,t)-.32f*M.S(32,35,t);
        a.turn=(Heading(t+.32f)-Heading(t-.32f))/.64f;
        a.tailTurn=(Heading(t-.03f)-Heading(t-.9f))/.87f;
        a.look=(Heading(t+.73f)-Heading(t+.067f))/.663f;
        a.nod=(Point(t+.51f).y+Point(t-.51f).y-2*Point(t).y)*.038f*M.S(3,4.9f,t);
        a.load=M.Limit(.58f*a.nod+.54f*M.Abs(a.bank),-.64f,1.16f);
        a.spread=M.Window(2.19f,2.97f,3.12f,3.48f,t)*M.S(0,.25f,a.flap);
        a.wind=M.Sat(a.speed/75);a.launch=M.Window(2.95f,3.22f,3.65f,4.6f,t);
        a.p.y+=.13f*M.Sin(2.42f*t)*a.perch+.294f*a.flap*M.Cos(a.phase-.27f);
        return a;
    }
    public static Camera Shot(Pose a){
        float t=a.time;
        float dive=M.Window(4,5.65f,7.6f,9.25f,t),fast=M.Window(4.6f,7,12.2f,15,t);
        float high=M.Window(26.6f,30.7f,34,37.9f,t),reveal=M.S(35.4f,42.9f,t);
        float orbit=M.S(3.62f,-.65f,t);
        float yaw=M.Lerp(Heading(t-.21f),a.yaw,.32f)+orbit*.139f+.594f*reveal;
        float pitch=M.Lerp(a.pitch-.064f,-.16f,orbit);
        float crest=M.S(2.51f,3.7f,t);
        float sweep=M.S(3.75f,5.76f,t);
        float departure=M.Lerp(M.Lerp(-.114f,.256f,crest),-.739f,sweep);
        pitch=M.Lerp(pitch,departure,M.Window(1.67f,2.76f,4.55f,6.41f,t));
        pitch=M.Lerp(pitch,.095f,reveal);
        float distance=20.4f+fast*2.1f+3.2f*dive-1.55f*orbit+high*1.6f+reveal*19.1f;
        float field=M.Window(7.87f,9.66f,11.45f,12.91f,t);
        distance+=field*.86f;
        float rise=4.57f+fast*.1f+.43f*orbit+high*2.3f+reveal*4.81f+field*.92f;
        Axes boom=new Axes(yaw,pitch,0);
        Camera c=new Camera();
        c.p=a.p-boom.f*distance+boom.u*rise;
        c.p+=boom.r*(.08f*M.Sin(5*t)+.14f*M.Sin(t*2.35f));
        c.p.y+=.105f*M.Sin(3.43f*t)-.15f*a.flap*M.Cos(a.phase);
        float bank=a.bank*.29f;
        V gaze=a.p+boom.u*(1.74f+.81f*orbit+.73f*high+1.52f*reveal)+boom.r*(a.bank*1.6f+2.31f*orbit)+a.Axis.f*1.28f;
        V dir=(gaze-c.p).Unit;
        c.axis=new Axes(M.Atan(dir.x,dir.z),M.Atan(dir.y,dir.Flat.Len),bank);
        c.fov=53.5f+fast*6.9f+dive*2.5f-orbit*3.5f-3*high+12.5f*reveal;
        return c;
    }
}