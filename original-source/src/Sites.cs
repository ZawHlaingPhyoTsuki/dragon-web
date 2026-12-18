using System;
using System.Collections.Generic;

struct Site{
    public float x,z,h,rad,outer,size,yaw;
    public int tiers;
    public Site(float east,float north,float height,float topRadius,float edge,float scale,int levels,float angle){
        x=east;z=north;h=height;rad=topRadius;outer=edge;size=scale;tiers=levels;yaw=angle;
    }
    public static Site[] All={
        new Site(-143,510,41,20,105,1.09f,5,-.26f),
        new Site(89,429,19,16,47,.78f,3,-.51f),
        new Site(-230,833,214,37,201,2.31f,7,.33f),
        new Site(208,954,163,32,162,1.8f,5,.11f),
        new Site(-82,682,23,14,71,.67f,3,.42f),
        new Site(-95,1126,105,17,57,.87f,3,.3f),
        new Site(127,1201,146,24,98,1.39f,5,1.23f),
        new Site(-213,1438,287,29,142,1.71f,7,.35f),
        new Site(67,1546,231,28,104,1.72f,5,-.164f),
        new Site(436,2865,251,88,299,4.27f,7,.42f),
        new Site(283,2774,118,46,102,1.31f,3,.273f),
        new Site(681,3050,144,63,175,2.06f,5,-.71f),
        new Site(-305,3031,148,74,262,3.07f,5,.04f),
        new Site(-451,3275,83,51,142,1.47f,3,.09f),
        new Site(1205,3610,245,107,416,4.13f,7,.17f),
        new Site(-968,2626,246,63,298,2.37f,5,-.54f),
        new Site(159,3948,177,115,261,2.88f,5,.55f),
        new Site(1133,2252,219,47,251,1.79f,5,-.16f),
        new Site(-1347,105,286,75,229,2.05f,5,.51f),
        new Site(1829,217,293,86,225,3.15f,7,-.61f),
        new Site(-264,-713,177,69,208,2.63f,5,.17f),
        new Site(90,-1451,245,83,276,2.75f,5,-.49f)
    };
    public static float Terraces(float x,float z,float h){
        foreach(Site s in All){
            float dx=x-s.x,dz=z-s.z;if(M.Abs(dx)>s.outer||M.Abs(dz)>s.outer)continue;
            float d=M.Root(dx*dx+dz*dz);
            float u=M.S(s.rad,s.outer,d);
            float w=M.N(x*.09f,z*.082f)*.29f+M.N(x*.017f,z*.018f)*.71f;
            float rim=M.S(s.rad,s.outer,d+(w-.5f)*(s.outer-s.rad)*.45f*M.S(0,.218f,u));
            h=M.Lerp(s.h,h,rim)+(w-.5f)*s.h*.17f*M.Sin(M.Pi*rim);
        }
        return h;
    }
    public static bool Reserved(float x,float z,float margin=4){
        foreach(Site s in All){
            if(M.Abs(x-s.x)<s.rad+margin&&M.Abs(z-s.z)<s.rad+margin)return true;
        }
        return false;
    }
}
struct Bound{
    public V c;public float r,top;
    public Bound(V p,float radius,float height){c=p;r=radius;top=p.y+height;}
}
