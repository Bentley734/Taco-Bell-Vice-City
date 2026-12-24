using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
class Menu {
 const string home="work/tb-design/", dir="World Artwork/Taco Bell - Counter Screens";
 const string purple="5B129E",dark="261837", gold="FFDA3A", white="FFFFFF", lilac="E9D2FF";
 const string heavy="Impact",bold="Arial Black",mid="Inter SemiBold",plain="Inter",goth="Franklin Gothic Medium";
 const int ss=3;
 static Graphics G;
 static Color C(string hex)=>ColorTranslator.FromHtml("#"+hex);
 static SolidBrush B(string c)=>new(C(c));
 static void Setup(Graphics g){
   g.SmoothingMode=SmoothingMode.AntiAlias;
   g.CompositingQuality=CompositingQuality.HighQuality;
   g.InterpolationMode=InterpolationMode.HighQualityBicubic;
   g.PixelOffsetMode=PixelOffsetMode.HighQuality;
 }
 static void Block(float x,float y,float w,float h,string c){using var b=B(c);G.FillRectangle(b,x,y,w,h);}
 static void Grad(float x,float y,float w,float h,string c1,string c2,float angle=0){
   using var b=new LinearGradientBrush(new RectangleF(x-2,y-2,w+4,h+4), C(c1),C(c2),angle); G.FillRectangle(b,x,y,w,h);
 }
 static void Shape(string c,params PointF[] pts){using var b=B(c); G.FillPolygon(b,pts);}
 static void Rule(float x,float y,float w,string c,float thick=2)=>Block(x,y,w,thick,c);
 static void Circle(float x,float y,float r,string color){using var b=B(color);G.FillEllipse(b,x-r,y-r,2*r,2*r);}
 static void Show(string text, float x,float y,float cap,float limit,string color=white,string font=heavy,float anchor=0,float aspect=1, bool fit=false){
   using var face=new FontFamily(font);
   using var path=new GraphicsPath(FillMode.Winding);
   path.AddString(text,face,0,100f,PointF.Empty,StringFormat.GenericTypographic);
   var bounds=path.GetBounds();
   float w=fit?limit:Math.Min(limit,cap*bounds.Width/bounds.Height*aspect);
   float sx=w/bounds.Width,sy=cap/bounds.Height;
   using var mat=new Matrix(sx,0,0,sy,x-w*anchor-sx*bounds.Left,y-sy*bounds.Top);
   path.Transform(mat);
   using var brush=B(color); G.FillPath(brush,path);
 }
 static void Resize(Graphics g,Image f,RectangleF dest,RectangleF src){
   using var attr=new ImageAttributes();attr.SetWrapMode(WrapMode.TileFlipXY);
   g.DrawImage(f, new[]{new PointF(dest.Left,dest.Top),new PointF(dest.Right,dest.Top),new PointF(dest.Left,dest.Bottom)},src,GraphicsUnit.Pixel,attr);
 }
 static Image Photo(string key)=>Image.FromFile(home+"assets/"+key+".png");
 static void ImageBox(string key,float x,float y,float w,float h){
   using var f=Photo(key); Resize(G,f,new(x,y,w,h),new(0,0,f.Width,f.Height));
 }
 static void Bell(float x,float y,float size,string color=white){
   var st=G.Save();G.TranslateTransform(x,y);G.ScaleTransform(size/100f,size/100f);
   using var b=B(color);using var p=new GraphicsPath(FillMode.Alternate);
   p.AddArc(0,0,100,99,180,180);p.AddLine(100,49.5f,100,98);p.AddLine(100,98,0,98);p.CloseFigure();
   p.StartFigure();p.AddBezier(10,86,23,69,15,57,22,41);
   p.AddBezier(22,41,24,36,28,30,34,28);p.AddBezier(34,28,30,17,48,14,49,24);
   p.AddBezier(49,24,67,23,68,44,88,53);p.AddBezier(88,53,105,69,25,102,10,86);p.CloseFigure();
   G.FillPath(b,p);p.Reset();
   p.AddBezier(13,86,16,72,79,47,87,57);p.AddBezier(87,57,92,66,35,96,13,86);p.CloseFigure();
   p.StartFigure();p.AddBezier(31,81,29,75,39,70,44,69);p.AddBezier(44,69,51,78,41,86,31,81);p.CloseFigure();
   G.FillPath(b,p);G.Restore(st);
 }
 static void Wordmark(float x,float y,float size,string color=white){
   Bell(x,y,size,color);Show("TACO BELL",x+1.22f*size,y+.305f*size,.39f*size,3.18f*size,color,bold,0,1,true);
 }
 static void Header(string title) {
   Grad(0,0,1024,87,"4A0A90","8A22C7",4);
   Shape("6512AC",new(677,0),new(740,0),new(682,87),new(619,87));
   Shape("7820BE",new(755,0),new(801,0),new(743,87),new(697,87));
   Shape("8027C6",new(817,0),new(913,0),new(855,87),new(759,87));
   Show(title,32,19,50,613,white,heavy,0,1.17f);Wordmark(765,18,52);
 }
 static void Number(int n,float x,float y,string fg=white,string bg=purple,float r=34) {
   Circle(x,y,r,bg);Show(n.ToString(),x,y-r*.56f,r*1.12f,r*1.1f,fg,heavy,.5f,1.22f);
 }
 static void Drop(float x,float y,float w,float h) {
   using var p=new GraphicsPath();p.AddEllipse(x-w/2,y-h/2,w,h);
   using var grad=new PathGradientBrush(p){CenterColor=Color.FromArgb(85,50,21,20),SurroundColors=new[]{Color.FromArgb(0,50,21,20)}};
   G.FillEllipse(grad,x-w/2,y-h/2,w,h);
 }
 static void Promo() {
   ImageBox("crunch",0,0,1024,576);
   Wordmark(38,30,60);
   Shape(gold,new(39,125),new(309,125),new(297,172),new(27,172));
   Show("1  /  SIGNATURE COMBO",48,138,20,236,"2B093F",bold,0,1,true);
   Show("CRUNCHWRAP",32,190,79,410,white,heavy,0,1,true);
   Show("SUPREME",32,281,81,331,gold,heavy,0,1,true);
   Show("®",369,282,18,18,gold,mid);
   Show("$8.99",33,397,76,284,white,heavy,0,1.15f);
   Show("With a crunchy taco",36,496,22,289,white,mid);
   Show("and a large drink",36,525,22,279,white,mid);
 }
 record Dish(string Name, string Price, string Line, RectangleF Box, float Height);
 static void Combo(int index,string name,string key,Dish left,Dish right,string extra,string price){
   G.Clear(Color.White);
   using var f=Photo(key);
   for(int side=0;side<2;side++){
     var d=side==0?left:right;
     float cx=256+512*side;
     float s=Math.Min(d.Height/d.Box.Height,435/d.Box.Width);
     float w=d.Box.Width*s, h=d.Box.Height*s;
     float cy=228;
     float bottom=cy+h/2;
     if(key!="tacos")Drop(cx,bottom-3,w*1.1f,23);
     var clip=G.Save();G.SetClip(new RectangleF(512*side,87,512,280));
     var outer=side==0?new RectangleF(0,0,key=="special"?841:874,f.Height):new RectangleF(key=="special"?841:874,0,f.Width-(key=="special"?841:874),f.Height);
     Resize(G,f,new(cx-w/2-(d.Box.X-outer.X)*s,cy-h/2-d.Box.Y*s,outer.Width*s,outer.Height*s),outer);
     G.Restore(clip);
     Number(index+side,512*side+63,146);
     Show(d.Name,cx,366,42,460,dark,heavy,.5f,1.04f);
     Show(d.Line,cx,421,21,455,"524A58",mid,.5f);
     Show(d.Price,cx,456,43,204,purple,bold,.5f,.97f);
   }
   Block(511,118,2,376,"DED9E2");
   Header(name);
   Grad(0,516,1024,60,"331054","53118A");
   Show(extra,32,535,23,786,white,bold,0,.92f); Show(price,991,532,28,250,gold,bold,1,.90f);
 }
 static void Party(){
   Grad(0,0,1024,576,"390267","8C20D1",8);
   Shape("9122D0",new(811,0),new(1024,0),new(1024,576),new(432,576));
   Shape("A639E2",new(1024,70),new(1024,576),new(691,576));
   Wordmark(35,30,52);
   Show("PARTY PACKS",31,99,79,501,white,heavy,0,1.06f);
   Show("TACO PARTY PACK",34,232,34,320,white,heavy,0,1.04f);
   Show("12 crunchy or soft tacos",36,279,21,325,lilac,mid);
   Show("$21.99",34,313,46,216,gold,bold,0,.94f);
   Rule(36,383,301,"A25ACF",1.5f);
   Show("SUPREME PARTY PACK",34,407,34,338,white,heavy,0,1.04f);
   Show("12 Supreme tacos",36,454,21,307,lilac,mid);
   Show("$28.99",34,488,46,216,gold,bold,0,.94f);
   Drop(705,502,610,61);
   ImageBox("party",377,153,640,640*2/3f);
 }
 static void Sides(){
   G.Clear(Color.White);
   Block(563,0,461,20,"3F0061");using(var freeze=Photo("freeze")){Resize(G,freeze,new(563,0,461,15),new(0,0,freeze.Width,5));Resize(G,freeze,new(563,14,461,576),new(0,0,freeze.Width,freeze.Height));}
   Grad(0,0,569,87,"4A0A90","7815BA");
   Show("SIDES & SWEETS",31,19,50,510,white,heavy,0,1.11f);
   void Row(string txt,string pr,int y){
     Show(txt,34,y,24.5f,381,dark,mid);
     Show(pr,529,y-1,25,106,purple,bold,1,.9f);
   }
   Row("Chips & Nacho Cheese","$2.49",112);
   Row("Cheesy Fiesta Potatoes","$2.79",168);
   Row("Cinnamon Twists","$1.49",224);
   Row("Cinnabon Delights  (2 pack)","$2.49",280);
   foreach(var y in new[]{151,207,263,458,514}) Rule(34,y,495,"E3DFEA",1.5f);
   Grad(0,332,569,67,"4A0A90","7815BA");
   Show("DRINKS",32,346,39,356,white,heavy,0,1.11f);
   Row("Medium Fountain Drink","$2.69",418);
   Row("Large Fountain Drink","$2.99",474);
   Row("Bottled Water","$1.99",530);
   Show("BAJA BLAST",795,19,49,397,"61FFE4",heavy,.5f,1.23f);
   Show("FREEZE",795,81,54,342,white,heavy,.5f,1.24f);
   var st=G.Save();G.TranslateTransform(932,430);G.RotateTransform(-6);
   Circle(0,0,70,gold);
   Show("REGULAR",0,-33,15,93,"380D55",bold,.5f,.9f);
   Show("$3.49",0,-9,38,111,"380D55",heavy,.5f,1.08f);G.Restore(st);
 }
 static readonly string[] titles={"Crunchwrap Supreme","Taco Combos","Burrito Combos","Specialty Combos","Party Packs","Sides and Drinks"};
 static void Export(int idx,Action draw){
   using var large=new Bitmap(1024*ss,576*ss,PixelFormat.Format32bppPArgb);
   using var g=Graphics.FromImage(large);Setup(g);g.ScaleTransform(ss,ss);G=g;G.Clear(C(dark));draw();
   using var output=new Bitmap(1024,512,PixelFormat.Format24bppRgb);
   using(var small=Graphics.FromImage(output)){
      Setup(small);Resize(small,large,new(0,0,1024,512),new(0,0,large.Width,large.Height));
   }
   var p=File.ReadAllLines("work/menumodel/taco.tsv")[idx-1].Split('\t');
   string file=Path.Combine(dir,$"{idx:00} - {titles[idx-1]} - {Path.GetFileNameWithoutExtension(p[0])}-{p[1]}.png");
   output.Save(file,ImageFormat.Png);Console.WriteLine(file);
 }
 static void Proof(bool models){
   int W=models?800:624,H=W*9/16,gap=models?22:10;
   using var sheet=new Bitmap(W*2+gap*3,H*3+gap*4,PixelFormat.Format24bppRgb);
   using var g=Graphics.FromImage(sheet);Setup(g);g.Clear(C("17141D"));
   for(int i=0;i<6;i++){
     string path=models?home+"renders/"+(i+1)+".png":Directory.GetFiles(dir,$"{i+1:00}*.png").Single();
     using var f=Image.FromFile(path);
     Resize(g,f,new(gap+(i%2)*(W+gap),gap+(i/2)*(H+gap),W,H),new(0,0,f.Width,f.Height));
   }
   sheet.Save(models?"World Artwork/Taco Bell - Screen Preview.png":home+"preview.png",ImageFormat.Png);
 }
 static void Main(string[] args){
   if(args.Contains("proof")){Proof(true);return;}
   Directory.CreateDirectory(dir);
   Export(1,Promo);
   Export(2,()=>Combo(2,"TACO COMBOS","tacos",
     new("3 CRUNCHY TACOS","$7.49","Seasoned beef  +  a large drink",new(25,179,812,579),245),
     new("3 DORITOS LOCOS TACOS","$9.99","Nacho Cheese Supreme  +  a large drink",new(932,173,818,586),245),
     "SWAP CRUNCHY TACOS FOR SOFT TACOS","FREE"));
   Export(3,()=>Combo(4,"BURRITO COMBOS","burritos",
     new("BEEFY 5-LAYER BURRITO","$7.99","With a crunchy taco  +  a large drink",new(4,103,841,667),247),
     new("GRILLED CHEESE BURRITO","$9.49","With a crunchy taco  +  a large drink",new(896,168,867,602),232),
     "ADD CHIPS & NACHO CHEESE","+ $2.49"));
   Export(4,()=>Combo(6,"SPECIALTY COMBOS","special",
     new("2 CHALUPAS SUPREME","$11.99","With a crunchy taco  +  a large drink",new(20,104,804,682),250),
     new("CHICKEN QUESADILLA","$9.99","With a crunchy taco  +  a large drink",new(854,200,903,552),229),
     "ADD CINNAMON TWISTS","+ $1.49"));
   Export(5,Party);
   Export(6,Sides);
   Proof(false);
 }
}
