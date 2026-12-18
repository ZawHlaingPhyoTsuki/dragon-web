Texture2D<float4> Slate:register(t7);
Texture2D<float4> OldRoads:register(t15);
Texture2D<float4> MirrorColor:register(t13);
Texture2D<float> MirrorDepth:register(t14);
struct InV {float4 p:TEXCOORD0;float4 n:TEXCOORD1;float4 col:TEXCOORD2;float4 uv:TEXCOORD3;};
struct Frag {
    float4 pos:SV_Position;float3 p:TEXCOORD0;float4 n:TEXCOORD1;float4 col:TEXCOORD2;
    float4 uv:TEXCOORD3;nointerpolation float m:TEXCOORD4;
};
Frag emitV(InV v){
    Frag f;
    f.pos=position(v.p.xyz);f.p=v.p.xyz;f.n=v.n;f.col=v.col;f.uv=v.uv;f.m=v.p.w;
    return f;
}
Frag Solid(InV v){
    if(v.p.w==12){
        float q=v.uv.y;
        v.p.xz+=q*.033*float2(sin(v.p.z*2.356+TIME*3.1+v.p.y*1.653),cos(v.p.x+TIME*2.118));
    }
    if(v.p.w==10){
        float w=v.uv.y;
        float phase=TIME*4.1-w*7.92+v.p.x*.124;
        v.p.x+=w*(.79+.36*sin(phase));
        v.p.z-=w*(1.12+.37*sin(phase+v.uv.x*2));
        v.p.y+=w*(.31+.28*cos(phase));
        v.n.xyz=normalize(float3(cos(phase+v.uv.x),.18*sin(phase),-1));
    }
    return emitV(v);
}
float4 Shadow(Frag f):SV_Target{return 1;}

float2 veinRock(float3 pos,float3 n,out float3 perturb){
    float3 m=sqr(sqr(abs(n)));
    m/=max(dot(m,1),.0001);
    float4 x=Slate.Sample(Repeat,pos.zy);
    float4 y=Slate.Sample(Repeat,pos.xz+float2(.47,.08));
    float4 z=Slate.Sample(Repeat,pos.xy-float2(.38,.14));
    float3 ax=float3(0,x.g-.5,x.r-.5);
    float3 ay=float3(y.r-.5,0,y.g-.5);
    float3 az=float3(z.r-.5,z.g-.5,0);
    perturb=ax*m.x+ay*m.y+az*m.z;
    return x.ba*m.x+y.ba*m.y+z.ba*m.z;
}
float3 stones(float3 p,inout float3 n,out float relief){
    float2 coordinates=float2(dot(p.xz,float2(.86,.54)),p.y*.88+.27*p.x-.225*p.z);
    coordinates+=19*(field(p.xz*.0021+p.y*.0011).rg-.5);
    float4 bed=field(coordinates*.0027);
    float4 detail=field(coordinates*float2(.021,.038)+bed.x*.068);
    float4 chips=field((p.xy+p.z*float2(.2,.4))*.123);
    float vein=abs(detail.r-.47+bed.g*.16-.08);
    float tectonic=abs(frac(coordinates.y*.158+bed.r*4+detail.g*.258)-.48);
    relief=bed.g*.33+detail.r*.42+detail.g*.13+chips.g*.12-.047*ease(.062,.008,vein)-.06*ease(.081,.003,tectonic);
    float3 mineral=lerp(float3(.102,.127,.127),float3(.26,.245,.21),sat(bed.r*1.92-.46));
    float3 tilt,chip;
    float3 pos=p;
    pos.y+=p.x*.157-p.z*.083;
    float slope=ease(.93,.42,n.y);
    float2 strata=veinRock(pos*float3(.029,.058,.029),n,tilt);
    float2 granule=veinRock(pos*.1661,n,chip);
    float ao=sat(.33+strata.x*.954+granule.x*.403);
    float pressure=sat(.5+.89*(strata.x-.5)+.681*(granule.x-.5));
    float shelf=frac(coordinates.y*.246+bed.r*2.6+detail.g*.56);
    float seam=ease(.014,.131,shelf)*ease(.996,.773,shelf);
    float glaze=ease(.05,.011,abs(detail.r-.372))*ease(.42,.618,bed.g);
    float mineralLine=ease(.123,.022,abs(shelf-.178))*(1-seam);
    n=normalize(n+(.121+.831*slope)*(tilt+.757*chip)+float3(.128,seam-.64,.097)*slope*.272);
    mineral*=.638+.391*seam;
    mineral+=float3(.163,.129,.081)*(glaze+.212*mineralLine);
    float stain=ease(.51,.73,strata.y+.56*(granule.y-.5));
    mineral=lerp(mineral,float3(.33,.241,.142),stain*.71);
    relief=.43*relief+.57*pressure;
    float contrast=max(.064,.98+1.84*(relief-.5)+1.01*(pressure-.5)-.12*ease(.071,.012,vein));
    return mineral*contrast*ao;
}
float3 terrain(float3 p,inout float3 n,float dist,out float wet){
    float4 belt=field(p.xz*.00057+float2(.54,.4));
    float4 tufts=field(p.xz*.0091);
    float4 grain=field(p.xz*.069);
    float height=p.y+70*(belt.x-.5);
    float fertile=ease(.073,.6,belt.r+tufts.g*.22-.19);
    float3 moss=lerp(float3(.032,.083,.061),float3(.126,.186,.083),tufts.x);
    float3 gold=lerp(float3(.285,.115,.019),float3(.82,.52,.112),sat(belt.g+tufts.r*.66+grain.r*.12-.4));
    float openField=ease(197,81,abs(p.x))*ease(995,829,p.z)*ease(65,220,p.z);
    float autumn=max(openField,ease(.32,.56,belt.b+tufts.r*.35-.12)*ease(510,28,height));
    float3 cover=lerp(moss,gold,autumn);
    cover*=.53+.58*tufts.g+.3*grain.r+.38*(belt.a-.5);
    // Cross-slope swathes of silvergrass, interspersed with old hedgerows.
    float gust=dot(p.xz,float2(.36,.141))+.87*sin(.154*p.x+TIME*.832)-TIME*2.49;
    float rows=sin(gust+(grain.b-.5)*2)*.55+.45*cos(gust*2.41+p.z*.308+tufts.g);
    float4 village=OldRoads.Sample(Clamp,(p.xz+float2(256,32)+.74*(grain.xy-.5)+1.9*(tufts.zw-.5))/float2(512,1024));
    village*=ease(252,218,abs(p.x))*ease(-16,18,p.z)*ease(971,894,p.z);
    float ruts=village.r;
    float4 close=field(p.xz*.172+tufts.r*.01);
    float4 chaff=field(p.xz*float2(.371,.712)+close.r*.009);
    float flowers=ease(.45,.728,belt.y*.71+grain.x*.21+.19*tufts.r);
    cover*=1+.128*rows*autumn+.37*(close.g-.5)+.39*(grain.b-.5)+.44*(chaff.y-.5);
    cover*=lerp(float3(.81,.86,.67),float3(1.27,1.17,1.12),flowers*.76+.18);
    cover=lerp(cover,cover*float3(.52,.74,.75),village.a);
    cover=lerp(cover,float3(.17,.18,.056)*(.46+grain.g),sat(village.b*1.15));
    float3 dirt=lerp(float3(.235,.097,.04),float3(.49,.29,.137),.13+tufts.g*.24+.41*close.r);
    cover=lerp(cover,dirt*(.51+grain.g),ease(.09,.99,ruts+.24*(close.g-.5))*(.81+.48*(tufts.x-.5)));
    cover*=1-.8*village.g;
    cover*=.9+.1*sin(gust*2.15+tufts.g*7)+.22*(saturate(chaff.a*1.6)-.76);
    float relief;float3 rockNormal=n;float3 rock=stones(p,rockNormal,relief);
    float rugged=1-n.y+(.55-belt.g)*.31+.33*(.6-tufts.g)+.2*(.54-grain.r);
    float3 land=lerp(cover,rock,ease(.155,.61,rugged));
    n=normalize(lerp(n,rockNormal,ease(.23,.63,rugged)));
    if(p.y>295){
        float3 tilt;
        float2 crag=veinRock(p*.0023+float3(.21,0,.77),n,tilt);
        float mask=ease(295,632,p.y);
        n=normalize(n+tilt*.916*mask);
        land*=1+(crag.x-.52)*1.792*mask;
    }
    float2 screeUV=float2(p.x*.0043+p.z*.00137,p.y*.00118);
    float4 scree=field(screeUV+.063*belt.r+.017*tufts.z);
    float gullies=sat(4.41*(scree.r-.489)+.64*(scree.g-.41));
    float snow=ease(644,984,p.y+313*(belt.x-.5)+157*(tufts.r-.5)+124*gullies)*
        ease(.082,.701,n.y+.516*(belt.y-.5)+.37*(gullies-.386));
    float upland=ease(287,760,p.y);
    land=lerp(land,land*float3(.662,.699,.791)*(.479+.71*scree.y+.46*gullies),upland);
    float pasture=ease(436,78,p.y)*ease(.54,.912,n.y)*(1-openField);
    float strips=ease(.37,.573,grain.r*.36+belt.g*.44+tufts.g*.2);
    land*=1+pasture*(.23*strips-.17);
    float timber=ease(.279,.614,belt.r+.19*(tufts.g-.5))*ease(97,318,height)*ease(871,419,height);
    land=lerp(land,float3(.037,.086,.046)*(.113+1.446*tufts.r),timber*ease(.429,.783,n.y)*.86);
    land=lerp(land,float3(.719,.856,1.023)*(.55+.57*belt.g+.211*scree.x),snow);
    float edge=p.y+tufts.g*1.56+grain.x*.72;
    wet=ease(3.1,.73,edge);
    land=lerp(land,rock*(.5+edge*.12),ease(5.36,1.68,edge));
    float3 rough=float3(grain.y-.5,tufts.w-.5,grain.z-.5);
    n=normalize(n+rough*(.18+.36*sat(rugged))*(1-.7*distance(n,float3(0,1,0))*.28));
    return land;
}
#ifdef FREE_CAMERA
// Only for the interactive chase camera. Soften objects in the sight line
// during a close pass under a lintel or beside a rock. The foreground edge
// is dithered to preserve the original depth ordering of the scene.
float4 freeSurface(Frag f):SV_Target{
    if(f.m>=2){
        float3 arm=BEAST-EYE,eyeToPoint=f.p-EYE;
        float arm2=dot(arm,arm),dist2=dot(eyeToPoint,eyeToPoint);
        if(dist2<arm2+12){
            float t=sat(dot(eyeToPoint,arm)/max(.1,arm2));
            float radius=lerp(2.07,6.81,t);
            float show=ease(.714,1.07,length(eyeToPoint-arm*t)/radius);
            show=lerp(show,1,ease(.894,1,t))*ease(1.13,3.62,sqrt(dist2));
            clip(show-igrain(f.pos.xy));
        }
    }
#else
float4 surface(Frag f):SV_Target{
#endif
    float3 p=f.p,n=normalize(f.n.xyz),view=EYE-p;
    if(C[15].x>.5&&p.y<-.16)discard;
    float dist=length(view);view/=dist;
    float ao=f.n.w,mat=f.m,wet=0;
    float3 albedo=sqr(f.col.rgb),emission=0;
    if(mat<.5)albedo=terrain(p,n,dist,wet);
    if(mat==1){
        float2 flow=float2(TIME*.0032,TIME*.0092);
        float4 w=field(p.xz*.05+flow);
        float river=ease(835,983,p.z)*ease(1762,1509,p.z)*ease(273,97,abs(p.x));
        float4 eddy=field(p.xz*.0098+float2(.0034,.0121)*TIME+.024*w.r);
        float4 streams=field(p.xz*float2(.154,.047)+float2(0,TIME*.038)+eddy.xy*.059);
        float4 scale=field(p.xz*float2(.427,.516)+TIME*float2(.036,.117)+.062*w.y);
        float4 ripple=field(p.xz*float2(.03,.115)-TIME*float2(.00048,.0151)+w.x*.032);
        float2 normal=float2(ripple.y-.5,ripple.r+w.g-1)*.163+float2(w.r-.5,eddy.g-.5)*.182+
                        (streams.xy-.5)*float2(.124,.051)+(scale.gb-.5)*.08;
        float2 b=p.xz-BEAST.xz;
        float2 head=normalize(AHEAD.xz+.00001);
        float astern=-dot(b,head);
        float crossWing=dot(b,float2(head.y,-head.x));
        float side=abs(crossWing);
        float crest=side-3.12-.61*astern+(eddy.g-.47)*2;
        float force=ease(23,6,BEAST.y)*ease(-3,5,astern)*ease(60,14,astern)*WIND;
        float wake=(exp(-sq(crest*.546))+.44*exp(-sq((crest+3.796)*.793)))*force;
        normal+=float2(head.y,-head.x)*sign(crossWing)*wake*sin(crest*2.86)*.126;
        n=normalize(float3(normal.x,1,normal.y));
        float3 r=reflect(-view,n);
        float fres=.045+.71*pow(1-sat(view.y),4.7);
        float3 reflection=skyBase(r)*(.673+.25*sat(r.y));
        [branch]if(ULTRA>.5)reflection=lerp(reflection,sky(r),.423);
        float2 uv=f.pos.xy*PIXEL;
        float2 offset=(.0082*float2(w.b-.51,ripple.g-.51)+.195*n.xz)*ease(230,14,dist);
        float2 mirrorUV=uv+offset;
        float4 mirrored=MirrorColor.Sample(Clamp,mirrorUV);
        float range=eyeZ(MirrorDepth.SampleLevel(PointClamp,mirrorUV,0));
        float3 bounce=lerp(mirrored.rgb,float3(.398,.527,.586),1-exp(-range*.00079));
        reflection=lerp(reflection,bounce,mirrored.a*ease(5610,2166,range));
        fres=sat(.092+fres*.864+river*.124);
        float glare=pow(sat(dot(r,SUN)),651)+.357*pow(sat(dot(r,SUN)),76);
        float sh=sunShadow(p,n);
        float4 facets=field(p.xz*.28+float2(.018,.052)*TIME+float2(w.y,ripple.r)*.027);
        float waterline=eyeZ(MirrorDepth.SampleLevel(PointClamp,uv,0));
        float bank=abs(waterline-1/f.pos.w);
        float edge=ease(3.38,.24,bank+1.88*(w.g-.5));
        float glint=ease(.648,.847,.51*facets.b+.49*ripple.g)*edge;
        float3 water=lerp(float3(.007,.065,.091),float3(.046,.268,.221),sat(w.r+1.09*(ripple.g-.52)+.31*(facets.g-.5)))*(.527+.65*sh);
        water=lerp(water,lerp(float3(.006,.054,.107),float3(.019,.396,.324),sat(.24+eddy.r*.46+.99*(w.g-.38)))*(.542+.52*sh),river*.69);
        float rim=ease(.091,.016,abs(eddy.r+streams.g*.19-.574));
        float caustic=ease(.046,.001,abs(w.r+ripple.g*.215-.618))*ease(.323,.771,streams.g);
        water*=.809+.44*facets.g+.213*(streams.x-.54);
        water+=river*float3(.017,.166,.136)*(rim*.264+caustic)*(.5+.67*sh);
        float lace=ease(.087,.016,abs(streams.g+.267*scale.g-.623));
        float white=ease(.52,.724,.48*streams.r+.23*scale.g+.29*eddy.g);
        float froth=edge*(.23+.438*white+.37*lace)+glint*.446+wake*(.119+.593*lace+.649*white);
        if(p.z>870&&p.z<1660&&abs(p.x)<183){
            [unroll]for(int j=0;j<8;j++){
                float4 fall=C[24+j];
                float d=length((p.xz-fall.xz)*float2(1,.86));
                float mask=ease(fall.w*.56+11,fall.w*.26,d+(w.r-.5)*10);
                float crest=.43+.19*sin(d*2-TIME*3+ripple.r*8.1)+.54*ripple.g;
                float breaker=ease(.61,.92,cos(d*.99-TIME*2.91+streams.x*3.81+w.r*4)*.5+.5);
                float ring=ease(fall.w*.51+17,fall.w*.377,d+3*w.g);
                froth+=mask*crest+ring*(.52*lace+.74*white+.34*breaker*scale.g);
            }
            froth+=.18*ease(.41,.61,w.g)*ease(34,5,dist)*(.84*rim+.66*white+.88*lace);
            froth+=.31*rim*ease(.563,.674,streams.g);
        }
        float3 c=lerp(water,reflection,fres)+sh*glare*float3(5.5,3.8,1.3);
        float burst=ease(.71,.88,facets.z*.61+ripple.g*.39);
        c+=float3(.113,.201,.234)*burst*(.47+sh+edge+froth);
        float hue=sat(froth*(.791+.488*facets.g));c=lerp(c,float3(.546,.789,.865)*(.774+sh*.51),hue*.859);
        float sparkle=pow(sat(dot(normalize(n+float3(.31*(scale.x-.5),0,.26*(scale.y-.5))),normalize(SUN+view))),382);
        c+=sh*sparkle*float3(3.97,2.551,1.38);
        return float4(c,1);
    }
    if(mat>1.5){
        float4 stain=field((p.xz+p.y*float2(.55,.86))*.031);
        albedo*=.68+.67*stain.g;
        if(mat==2||mat==3){
            float depth;
            float3 rock=stones(p,n,depth);
            albedo=lerp(albedo,rock,mat==3?.896:.49)*(1.32-.42*ease(.4,.06,stain.r));
            if(mat==3){
                float3 grad=normalize(cross(ddy(p),ddx(p)));if(dot(grad,n)<0)grad=-grad;
                n=normalize(n*.85+.15*grad+(stain.xyz-.5)*.26);
                float moss=ease(.186,.752,n.y+.62*(stain.g-.5)+.42*(stain.r-.56));
                albedo=lerp(albedo*(.33+.56*stain.b+.63*stain.r),float3(.074,.132,.043)*(.56+.75*stain.g),moss);
                float algae=ease(.522,.645,stain.x+.31*(stain.b-.5)+.25*(depth-.5)+n.y*.12);
                albedo=lerp(albedo,float3(.103,.143,.039)*(.14+1.43*depth),algae*.71);
                float4 runnel=field((p.xz+p.y*.137)*.058+.069*stain.xy);
                float run=ease(.41,.641,runnel.r+.22*(depth-.47))*ease(46,9,p.y);
                wet=sat(ease(9,0,p.y)+.19*ease(.54,.647,stain.y)+.69*run);
                albedo*=1-.467*wet;
                albedo=lerp(albedo,float3(.039,.144,.08)*(.46+.83*stain.g),.82*ease(.476,.703,stain.r)*ease(.13,.66,n.y));
                emission+=float3(.005,.018,.015)*wet*ease(.541,.721,runnel.g)*ease(6,2,p.y);
                ao*=.638+.66*depth;
                ao*=.66+.37*stain.x;
            }
        }
        if(mat==5)albedo*=.66+.57*field(float2(p.x+p.z,p.y*.151)*.472).r;
        if(mat==6){
            float tile=abs(frac(f.uv.x*2.17)-.5);
            albedo*=.684+.84*ease(.12,.47,tile);
            albedo*=1-.38*ease(.35,.48,abs(frac(f.uv.y*2.216)-.5));
            wet=.174;
        }
        if(mat==7){wet=.52;emission+=albedo*.19;}
        if(mat==9){
            float a=abs(frac((p.x+.261*p.z)*2.47)-.5);
            float b=abs(frac(p.y*1.96)-.5);
            albedo=lerp(float3(.27,.14,.061),albedo,ease(.29,.391,max(a,b)));
            emission=albedo*.146;
        }
        if(mat==10)emission=albedo*.16;
        if(mat==11)emission=float3(6.07,1.84,.125)*(.93+.067*sin(TIME*6.32+.89*p.x));
        if(mat==13){
            float coil=abs(frac(p.y*5.8+stain.g*.063)-.5);
            float band=ease(.368,.486,coil);
            emission=albedo*float3(6.7,2.46,.432)*(1-.77*band)*(.937+.071*sin(TIME*3.88+p.z));
        }
        if(mat==12){emission=albedo*.18;albedo*=.67+.64*f.uv.y;}
    }
    float facing=dot(n,SUN);
    float shadow=sunShadow(p,n);
    float pool=canopyLight(p);
    shadow*=.388+.684*pool;
    float3 direct=float3(3.68,2.36,1.183)*shadow*sat(facing*.98+.044);
    float3 ambient=lerp(float3(.141,.113,.114),float3(.229,.392,.579),n.y*.5+.5);
    ambient*=ao;
    float gorge=ease(854,966,p.z)*ease(1740,1540,p.z)*ease(132,58,abs(p.x))*ease(190,32,p.y);
    if(gorge>.001&&(mat==0||mat==3)){
        float4 waves=field(p.xz*.028+p.y*.018+float2(.002,.018)*TIME);
        float light=sat(.55+.43*n.y-.298*n.x);
        float caustic=ease(.051,.01,abs(waves.g-.476))*ease(7,1,p.y);
        ambient+=gorge*(float3(.043,.162,.169)*(.59+.55*waves.x)+float3(.04,.078,.057)*caustic)*ease(52,2,p.y);
        ambient*=1+gorge*(light-.68)*.98;
        float rim=pow(1-sat(abs(dot(n,view))),3)*ease(.18,.71,dot(n,SUN)+.485);
        emission+=gorge*rim*float3(.043,.075,.071)*(.31+wet*.49);
    }
    if(mat==0||mat==3){
        float bounce=ease(2,67,p.y)*ease(218,66,p.y)*gorge;
        float edge=pow(1-sat(abs(dot(view,n))),4);
        ambient+=float3(.054,.138,.164)*bounce;
        emission+=wet*edge*(float3(.015,.041,.043)+.08*shadow);
        float crest=ease(418,928,p.y)*(.44+.56*sat(n.y));
        emission+=crest*float3(1.24,.552,.236)*edge*sat(.238+dot(SUN,n))*pool;
    }
    float3 color=albedo*(direct+ambient)+emission;
    float3 h=normalize(view+SUN);
    color+=float3(.428,.292,.193)*shadow*pow(sat(dot(n,h)),23)*(.042+.86*wet);
    return float4(max(color,0),1);
}
