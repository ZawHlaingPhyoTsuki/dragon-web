Texture2D<float4> MapleLeaf:register(t5);
struct Seed{float4 p:TEXCOORD0;float4 c:TEXCOORD1;float4 v:TEXCOORD2;};
struct Mote{float4 pos:SV_Position;float2 q:TEXCOORD0;float3 p:TEXCOORD1;float3 c:TEXCOORD2;nointerpolation float type:TEXCOORD3;float glow:TEXCOORD4;};
Mote Wind(Seed b,uint id:SV_VertexID){
    Mote o=(Mote)0;
    float kind=b.v.w;
    float3 p=b.p.xyz;
    float seed=b.v.x,rate=b.v.y;
    float age=frac(seed+TIME*(.048+.067*rate));
    if(kind==3){
        p=frac(p-EYE/78-float3(-TIME*.017,.0033*TIME,.002*TIME));
        p=EYE+(p-.5)*78;
    }
    float d=length(p-EYE);
    if(d>117&&kind!=3){o.pos=float4(2,2,0,1);return o;}
    float s=d;
    uint j=id%6;
    float2 uv=float2(j==1||j==2||j==4,j==2||j==4||j==5)*2-1;
    float angle=b.c.a+TIME*(1.79+2.91*rate);
    float tilt=.98*sin(TIME*2.31+angle*.42);
    float len=b.p.w;
    if(kind==0){
        p.y+=(1-age)*b.v.z;
        p.x+=age*12-6+1.3*sin(angle*.62);
        p.z+=1.6*cos(TIME*.82+seed*42);
        len*=ease(0,.088,age)*ease(1,.862,age);
    }
    if(kind==1){
        p.x+=age*6-3;
        p.y+=.56*sin(angle*.82);
        len*=ease(0,.126,age)*ease(1,.83,age);
    }
    float3 delta=p-BEAST;
    float along=dot(delta,AHEAD);
    float3 side=normalize(cross(float3(0,1,0),AHEAD));
    float r=dot(side,delta);
    float zone=ease(12,-3,along)*ease(-44,-10,along)*ease(16,9,abs(r))*ease(14,5,abs(delta.y))*WIND;
    float turn=along*.242+5*seed;
    if(kind<3){
        p+=zone*((.82+rate*2.5)*sin(turn)*side+side*sign(r)*2.63+float3(0,3.52+3.11*rate*cos(turn),0));
        p+=zone*1.63*AHEAD;
        angle+=zone*turn*1.27;
        tilt+=zone*1.48;
    }
    if(kind==2){angle=lerp(seed*30,angle,zone);tilt=lerp(1.482,tilt,zone);}
    float a,c;sincos(angle,a,c);
    float3 span=RIGHT*c+UP*a;
    float3 rise=(UP*c-RIGHT*a)*cos(tilt)+LOOK*sin(tilt);
    if(kind==2){
        span=lerp(float3(c,0,a),span,zone);
        rise=lerp(float3(-a,0,c),rise,zone);
    }
    if(kind==3){span=RIGHT;rise=UP;}
    d=length(p-EYE);
    len*=ease(105,52,d)*ease(1.62,5.02,d);
    if(kind==3)len*=ease(37,24,d);
    if(kind==1){
        len*=.42+zone*1.79;
        rise=normalize(rise*.36+AHEAD*.74);
    }
    p+=len*(span*uv.x+rise*uv.y*(kind==1?2.51:1));
    o.p=p;o.q=uv;o.pos=clipPos(p);o.c=sqr(b.c.rgb);o.type=kind;
    o.glow=.5+.5*cos(angle+tilt);
    return o;
}
float4 Leaf(Mote i):SV_Target{
    float4 shape=MapleLeaf.Sample(Clamp,i.q*.5+.5);
    float3 color=i.c;
    if(i.type==1||i.type==3){
        clip(.782-length(i.q));
        color*=i.type==3?.72+i.glow*2:.61+i.glow*.95;
    }else{
        clip(shape.a-.364);
        color*=.56+.57*shape.x;
        color.g*=.69+.43*shape.g;
    }
    float sh=sunShadow(i.p,float3(0,1,0));
    float3 light=float3(.683,.752,.849)+sh*float3(2.44,1.62,.648)*(.34+.66*i.glow);
    if(i.type==0)light*=.82+.31*i.glow;
    if(i.type==2)light*=.56;
    return float4(color*light,1);
}