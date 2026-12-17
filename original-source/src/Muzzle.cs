using System;
// Continuous lofts for the face, cheeks, lips and moving lower jaw.
sealed partial class Wyrm{
    // z, cheek radius, ridge, mouth line, jaw
    static readonly float[,] cheeks={
        {-1.02f,.293f,.301f,-.272f,-.384f},{-.69f,.571f,.521f,-.329f,-.477f},
        {-.31f,.764f,.667f,-.356f,-.59f},{.06f,.806f,.698f,-.365f,-.637f},
        {.34f,.767f,.588f,-.341f,-.604f},{.62f,.662f,.456f,-.288f,-.539f},
        {.91f,.529f,.282f,-.265f,-.472f},{1.13f,.451f,.21f,-.275f,-.45f},
        {1.39f,.468f,.212f,-.251f,-.418f},{1.59f,.506f,.222f,-.219f,-.385f},
        {1.77f,.449f,.152f,-.186f,-.339f},{1.92f,.289f,.109f,-.144f,-.258f},
        {1.981f,.043f,.032f,-.112f,-.192f},{1.989f,.001f,-.054f,-.066f,-.082f}
    };
    static float Form(int k,float u,int col){
        int last=cheeks.GetLength(0)-1;
        float l=cheeks[k,col],r=cheeks[k+1,col];
        return M.Herm(l,r,.5f*(r-cheeks[Math.Max(0,k-1),col]),.5f*(cheeks[Math.Min(last,k+2),col]-l),u);
    }
    static float Bulge(float x,float power){
        return (x<0?-1:1)*M.Pow(M.Abs(x),power);
    }
    void Mask(bool jaw){
        int first=nv;const int count=36,steps=52;
        float open=.037f+.084f*M.S(0,1,rest)*(.5f+.5f*breath)+.071f*beat*M.S(-.33f,.82f,M.Cos(phase));
        for(int j=0;j<=steps;j++){
            int k=Math.Min(12,j/4);float f=j*.25f-k;
            float z=Form(k,f,0),width=Form(k,f,1),top=Form(k,f,2),bottom=Form(k,f,3);
            float slit=M.S(.16f,1.78f,z);
            if(jaw){
                top=bottom-.009f;
                bottom=Form(k,f,4);
                width*=.953f;
            }
            float h=(top+bottom)*.5f-(jaw?slit*open:0);
            float radius=(top-bottom)*.5f;
            float cheek=M.S(.99f,.31f,z);
            float edge=M.S(1.31f,1.98f,z);
            for(int i=0;i<=count;i++){
                V cs=circles[count][i];float x=cs.x,y=cs.y;
                float wide=Bulge(x,.821f)*width*(1+(jaw?1:-1)*.112f*y);
                float lift=Bulge(y,jaw?.612f:.714f)*radius;
                lift+=cheek*.074f*M.S(.6f,1,y)*(jaw?0:1);
                V normal=head.Local(x*radius/M.Max(.012f,width),y,edge*.41f).Unit;
                V p=H(wide,h+lift,z-(jaw?.066f*slit:0));
                V tint=jaw?V.Lerp(Bone,Dark,M.S(.26f,.91f,y)):V.Lerp(Blue,Dark,M.S(.06f,-.63f,y));
                if(!jaw)tint=V.Lerp(tint,Jade,.54f*M.S(.66f,.966f,Math.Abs(x))*cheek);
                if(!jaw)tint=V.Lerp(tint,HideBlue,.76f*M.S(.7f,1.86f,z));
                float shade=.87f+.109f*y-.15f*M.S(.15f,-.482f,y);
                Add(p,normal,tint,jaw?Horn:Scale,i/(float)count,j*.065f,shade,3);
            }
        }
        for(int j=0;j<=steps;j++)for(int i=0;i<=count;i++){
            int k=first+j*(count+1)+i;
            V dx=v[k+(i<count?1:1-count)].p-v[k-(i>0?1:count-1)].p;
            V dz=v[k+(j<steps?count+1:0)].p-v[k-(j>0?count+1:0)].p;
            Vertex item=v[k];
            V n=dx.Cross(dz).Unit;
            if(n.Dot(item.n)<0)n=-n;
            item.n=(item.n*.21f+n*.79f).Unit;v[k]=item;
        }
        Grid(first,count,steps);
        if(jaw)return;
        // Recessed seam rolls upward toward the muzzle. It remains closed in
        // silhouette even while the jaw opens a little on a deep breath.
        int seam=nv;
        for(int j=0;j<=steps;j++){
            int k=Math.Min(12,j/4);float f=j*.25f-k;
            float z=Form(k,f,0),w=Form(k,f,1),h=Form(k,f,3);
            float gape=M.S(.16f,1.78f,z)*open;
            for(int i=0;i<=20;i++){
                V cs=circles[20][i];
                Add(H(cs.x*w*.817f,h-.5f*gape+cs.y*(.071f+.66f*gape),z-.032f),head.Local(cs.x,cs.y,0),Black,Hide,i/20f,j*.125f,.421f);
            }
        }
        Grid(seam,20,steps);
    }
    void Gaze(int side){
        float s=side;
        V outward=head.Local(s*.857f,.041f,.515f).Unit;
        Axes orbit=new Axes(outward,head.u+head.f*.11f);
        V pupil=H(s*.681f,.192f,.535f);
        float moment=t-1.815f;
        moment-=5.921f*(float)Math.Round(moment/5.921f);
        float blink=M.Bell(moment/.072f);
        float height=.102f*(1-.971f*blink);
        Ell(pupil,new V(.227f,.152f,.061f),orbit,Dark,Scute,20,9);
        Ell(pupil+outward*.042f,new V(.173f,height,.049f),orbit,V.Hex(0xd47c17),Eye,24,11);
        Ell(pupil+outward*.089f,new V(.033f,height*.84f,.014f),orbit,Black,Hide,12,8);
        if(blink<.91f)Ell(pupil+outward*.092f+head.u*height*.348f+head.f*.021f,new V(.018f,.018f,.018f),Ivory,Eye,7,5);
        V inside=H(.539f*s,.197f,.79f),outside=H(.829f*s,.27f,.266f);
        Arc(inside,pupil+outward*.163f+head.u*height*1.78f,outside,.03f,.078f,.057f,HideBlue,Dark,Scute,12,7);
        Arc(inside,pupil+outward*.113f-head.u*height*2.47f,outside,.024f,.058f,.031f,Bone,Gild,Horn,13,7);
        Arc(H(s*.301f,.295f,.865f),H(s*.674f,.468f,.614f),H(s*.97f,.539f,-.18f),.098f,.164f,.023f,Bone,Gild,Horn,15,9,.73f);
        // Flared nostril, with a raised cartilaginous edge.
        V tip=H(s*.305f,.189f,1.667f);
        Axes rim=new Axes(head.Local(.546f*s,.768f,.436f),head.f);
        Ell(tip,new V(.126f,.163f,.071f),rim,Blue,Scute,13,7);
        Ell(tip+rim.f*.055f,new V(.074f,.103f,.025f),rim,Black,Hide,12,7);
        for(int j=0;j<6;j++){
            float z=.71f+j*.169f;
            float x=M.Lerp(.64f,.457f,M.S(.71f,1.13f,z));
            V ridge=H(s*x,-.092f,z);
            Arc(ridge,ridge+head.Local(s*.125f,.054f,-.127f),ridge+head.Local(s*.194f,.167f,-.272f),
                .066f,.071f,.002f,Blue,j<3?Gild:Aqua,Scute,7,6);
        }
    }
}