using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;

internal sealed class InstallerWindow : Form
{
    static Color C(int hex) { return Color.FromArgb(255, Color.FromArgb(hex)); }
    static readonly Color Cream=C(0xFFF4ED), Mint=C(0x70F3DA), Muted=C(0xC1B3CF), Pink=C(0xFF79B6);
    const int ArtWidth=960,Offset=ArtWidth-512;
    readonly Bitmap mural=Resource("crew.jpeg"), bell=Resource("bell.png");
    readonly TextBox location=new TextBox();
    readonly float scale;
    readonly NeonButton check,install,remove,browse,quit;
    bool working, moving;
    Point anchor;
    string status, message;
    Color accent;
    int percent;
    static Bitmap Resource(string key) {
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream(key))
        using(var bmp=new Bitmap(stream))return new Bitmap(bmp);
    }
    static GraphicsPath Round(float x,float y,float w,float h,float r) {
        var p=new GraphicsPath();float d=2*r;
        p.AddArc(x,y,d,d,180,90);p.AddArc(x+w-d,y,d,d,270,90);
        p.AddArc(x+w-d,y+h-d,d,d,0,90);p.AddArc(x,y+h-d,d,d,90,90);p.CloseFigure();return p;
    }
    static void Write(Graphics g,string text,float x,float y,float width,float height,float size,Color color,
                      bool bold=false,bool center=false,bool wrap=false,string family="Segoe UI"){
        using(var font=new Font(family,size,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel))
        using(var brush=new SolidBrush(color))
        using(var fmt=new StringFormat()){
            fmt.Alignment=center?StringAlignment.Center:StringAlignment.Near;
            fmt.LineAlignment=wrap?StringAlignment.Near:StringAlignment.Center;
            fmt.Trimming=StringTrimming.EllipsisCharacter;
            if(!wrap)fmt.FormatFlags=StringFormatFlags.NoWrap;
            g.DrawString(text,font,brush,new RectangleF(x,y,width,height),fmt);
        }
    }
    static void Title(Graphics g,string text,string family,FontStyle style,RectangleF area,Color top,Color bottom,float tilt,float shear){
        using(var face=new Font(family,100,style,GraphicsUnit.Pixel))
        using(var path=new GraphicsPath()){
            path.AddString(text,face.FontFamily,(int)face.Style,100,new PointF(0,0),StringFormat.GenericTypographic);
            var r=path.GetBounds();
            using(var m=new Matrix()){
                m.Translate(-r.X,-r.Y,MatrixOrder.Append);
                m.Scale(area.Width/r.Width,area.Height/r.Height,MatrixOrder.Append);
                m.Shear(shear,0,MatrixOrder.Append);
                m.Rotate(tilt,MatrixOrder.Append);
                m.Translate(area.X,area.Y,MatrixOrder.Append);
                path.Transform(m);
            }
            using(var shadow=new Pen(C(0x1C0D30),5){LineJoin=LineJoin.Round})
            using(var ink=new LinearGradientBrush(path.GetBounds(),top,bottom,90f)){
                g.DrawPath(shadow,path);g.FillPath(ink,path);
            }
        }
    }
    sealed class NeonButton:Button{
        readonly float factor;
        readonly string kind;
        bool over,press;
        public NeonButton(string label,string type,float k){
            kind=type;factor=k;Text=label;AccessibleName=label;
            Cursor=Cursors.Hand;FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;
            SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer|ControlStyles.SupportsTransparentBackColor,true);
            BackColor=Color.Transparent;UseVisualStyleBackColor=false;
            TabStop=type!="close"&&type!="min";
        }
        protected override void OnMouseEnter(EventArgs e){over=true;Invalidate();base.OnMouseEnter(e);}
        protected override void OnMouseLeave(EventArgs e){over=press=false;Invalidate();base.OnMouseLeave(e);}
        protected override void OnMouseDown(MouseEventArgs e){press=true;Invalidate();base.OnMouseDown(e);}
        protected override void OnMouseUp(MouseEventArgs e){press=false;Invalidate();base.OnMouseUp(e);}
        protected override void OnGotFocus(EventArgs e){base.OnGotFocus(e);Invalidate();}
        protected override void OnLostFocus(EventArgs e){base.OnLostFocus(e);Invalidate();}
        protected override void OnPaint(PaintEventArgs e){
            var g=e.Graphics;g.ScaleTransform(factor,factor);g.SmoothingMode=SmoothingMode.AntiAlias;
            g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
            float w=Width/factor,h=Height/factor;
            if(kind=="min"||kind=="close"){
                using(var pen=new Pen(over?Pink:Muted,1.7f)){
                    float x=w/2,y=h/2;
                    if(kind=="min")g.DrawLine(pen,x-6,y,x+6,y);
                    else {g.DrawLine(pen,x-5,y-5,x+5,y+5);g.DrawLine(pen,x+5,y-5,x-5,y+5);}
                }return;
            }
            bool hot=over&&Enabled,primary=kind=="primary";
            using(var p=Round(1,1,w-2,h-2,primary?12:9)){
                if(primary&&Enabled){
                    using(var fill=new LinearGradientBrush(new RectangleF(0,0,w,h),hot?C(0xFFE49B):C(0xFFB873),hot?C(0xFF81C1):C(0xFF5B9E),8f))
                        g.FillPath(fill,p);
                }else{
                    using(var fill=new SolidBrush(hot?C(0x49305F):C(0x291F40)))g.FillPath(fill,p);
                    using(var edge=new Pen(hot?Pink:C(0x56436B),1.1f))g.DrawPath(edge,p);
                }
            }
            if(Focused&&ShowFocusCues)using(var fp=Round(4,4,w-8,h-8,8))using(var pen=new Pen(primary?C(0x381433):Mint,1.3f))g.DrawPath(pen,fp);
            Color ink=!Enabled?C(0x998BAE):primary?C(0x25122E):Cream;
            if(press)g.TranslateTransform(0,1);
            if(primary){
                Write(g,Text,0,0,w-24,h,18,ink,true,true);
                using(var pen=new Pen(ink,2.1f){StartCap=LineCap.Round,EndCap=LineCap.Round,LineJoin=LineJoin.Round}){
                    float a=w/2+73,b=h/2;
                    g.DrawLine(pen,a-9,b,a+9,b);g.DrawLines(pen,new[]{new PointF(a+3,b-6),new PointF(a+9,b),new PointF(a+3,b+6)});
                }
            }else Write(g,Text,0,-1,w,h,14.5f,ink,true,true);
        }
    }
    int U(float x){return (int)Math.Round(x*scale);}
    NeonButton ButtonAt(string text,string type,int x,int y,int w,int h,Action click,int tab){
        var b=new NeonButton(text,type,scale){Bounds=new Rectangle(U(x+Offset),U(y),U(w),U(h)),TabIndex=tab};
        b.Click+=delegate{click();};Controls.Add(b);return b;
    }
    public InstallerWindow(string folder):this(folder,0){}
    internal InstallerWindow(string folder,float previewScale) {
        Text="Taco Bell   |   Vice City Edition   •   2.0";
        AutoScaleMode=AutoScaleMode.None;FormBorderStyle=FormBorderStyle.None;
        DoubleBuffered=true;KeyPreview=true;StartPosition=FormStartPosition.CenterScreen;
        BackColor=C(0x170F28);Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Rectangle area=Screen.FromPoint(Cursor.Position).WorkingArea;
        using(var g=Graphics.FromHwnd(IntPtr.Zero))
            scale=previewScale>0?previewScale:Math.Min(g.DpiX/96f,Math.Min((area.Width-32)/(ArtWidth+512f),(area.Height-30)/640f));
        ClientSize=new Size(U(ArtWidth+512),U(640));
        location.BorderStyle=BorderStyle.None;location.BackColor=C(0x251C38);
        location.ForeColor=Cream;location.Font=new Font("Segoe UI",14*scale,FontStyle.Regular,GraphicsUnit.Pixel);
        location.Bounds=new Rectangle(U(570+Offset),U(292)-location.PreferredHeight/2,U(282),location.PreferredHeight);
        location.AccessibleName="Game folder";location.TabIndex=1;location.Text=folder??"";
        Controls.Add(location);
        browse=ButtonAt("Browse","browse",874,267,110,50,Choose,2);
        install=ButtonAt("Install full pack","primary",552,472,432,58,delegate{RunAction("install");},4);
        check=ButtonAt("Check files","check",552,542,210,46,delegate{RunAction("check");},0);
        remove=ButtonAt("Uninstall","remove",774,542,210,46,delegate{RunAction("uninstall");},5);
        ButtonAt("Minimize","min",930,10,36,38,delegate{WindowState=FormWindowState.Minimized;},6);
        quit=ButtonAt("Close","close",970,10,36,38,Close,7);
        AcceptButton=check;ResetReport();RefreshCommands();
        location.TextChanged+=delegate{ResetReport();RefreshCommands();};
        location.Enter+=delegate{Invalidate();};location.Leave+=delegate{Invalidate();};
        Shown+=delegate{if(check.Enabled)check.Focus();else browse.Focus();};
    }
    void ResetReport(){
        accent=Mint;status="Ready to check";percent=0;
        message="Close the game and any editors. Setup backs up the original textures and models before patching.";
        Invalidate();
    }
    void Choose(){
        using(var picker=new FolderBrowserDialog()){
            picker.Description="Choose the folder containing levels.rpf, data.rpf and packs.rpf.";
            picker.ShowNewFolderButton=false;
            if(Directory.Exists(FolderPath))picker.SelectedPath=FolderPath;
            if(picker.ShowDialog(this)==DialogResult.OK)location.Text=picker.SelectedPath;
        }
    }
    protected override void OnPaint(PaintEventArgs e) {
        var g=e.Graphics;g.ScaleTransform(scale,scale);
        g.SmoothingMode=SmoothingMode.AntiAlias;g.InterpolationMode=InterpolationMode.HighQualityBicubic;
        g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
        if(e.ClipRectangle.Left<U(ArtWidth))g.DrawImage(mural,new RectangleF(0,0,ArtWidth,640));
        g.TranslateTransform(Offset,0);
        using(var fill=new LinearGradientBrush(new Rectangle(512,0,517,641),C(0x321746),C(0x110E22),78f))g.FillRectangle(fill,512,0,517,641);
        using(var bar=new LinearGradientBrush(new Rectangle(512,0,4,640),C(0xFFB16B),C(0xFF48B0),90f))
            g.FillRectangle(bar,511,0,3,640);
        Write(g,"S T A N D A L O N E    /    V 2.0",552,20,350,20,12,Mint,true);
        g.DrawImage(bell,new RectangleF(549,66,89,89));
        Title(g,"TACO BELL","Impact",FontStyle.Regular,new RectangleF(657,74,325,66),C(0xFFF9DE),C(0xFFD2BB),0,-.12f);
        Title(g,"Vice City","Segoe Script",FontStyle.Bold,new RectangleF(743,140,226,59),C(0xFFABCE),C(0xFF459B),-6,-.14f);
        Write(g,"4 restaurants    •    47 textures    •    Custom 3D models",552,196,440,28,15.5f,Cream);
        Write(g,"GAME FOLDER",552,240,264,23,12.5f,Muted,true);
        using(var p=Round(553,268,309,48,9))
        using(var fill=new SolidBrush(C(0x251C38)))using(var line=new Pen(location.Focused?Mint:C(0x5C476C),1.2f)){
            g.FillPath(fill,p);g.DrawPath(line,p);
        }
        using(var brush=new SolidBrush(accent))g.FillEllipse(brush,555,350,8,8);
        Write(g,status,572,337,414,31,15.5f,accent,true);
        using(var p=Round(553,376,430,5,2.5f))using(var fill=new SolidBrush(C(0x443054))){
            g.FillPath(fill,p);
            if(percent>0)using(var bar=new LinearGradientBrush(new Rectangle(552,375,431,7),C(0xFFBE74),Pink,0f)){
                var save=g.Save();g.SetClip(new RectangleF(553,375,430*percent/100f,7));g.FillPath(bar,p);g.Restore(save);
            }
        }
        Write(g,message,552,397,432,68,14.6f,Muted,false,false,true);
        Write(g,"Game build 1.0.2.1     •     Allow 24 GiB of free space",551,600,434,20,12.5f,C(0xB2A0C5),false,true);
    }
    protected override void OnMouseDown(MouseEventArgs e){
        if(e.Button==MouseButtons.Left){moving=true;anchor=e.Location;Capture=true;}base.OnMouseDown(e);
    }
    protected override void OnMouseMove(MouseEventArgs e){
        if(moving&&e.Button==MouseButtons.Left)Location=new Point(Cursor.Position.X-anchor.X,Cursor.Position.Y-anchor.Y);
        base.OnMouseMove(e);
    }
    protected override void OnMouseUp(MouseEventArgs e){moving=false;Capture=false;base.OnMouseUp(e);}
    protected override void OnKeyDown(KeyEventArgs e){if(e.KeyCode==Keys.Escape&&!working)Close();base.OnKeyDown(e);}
    protected override void OnFormClosing(FormClosingEventArgs e){base.OnFormClosing(e);if(working&&e.CloseReason==CloseReason.UserClosing)e.Cancel=true;}
    protected override void Dispose(bool disposing){if(disposing){mural.Dispose();bell.Dispose();}base.Dispose(disposing);}
    string FolderPath {get{return location.Text.Trim().Trim('"');}}
    void RefreshCommands(){
        location.Enabled=browse.Enabled=quit.Enabled=!working;
        check.Enabled=install.Enabled=remove.Enabled=!working&&FolderPath.Length!=0;
    }
    async void RunAction(string action){
        string path=FolderPath;if(working||path.Length==0)return;
        if(action!="check"){
            bool adding=action=="install";
            string text=adding?"Back up the affected textures and models in TacoBell-Backups-v2 and patch the original game files?":
                "Restore the original textures, models, lighting and uniforms? This removes recognized edits from older Taco Bell versions too.";
            if(MessageBox.Show(this,text+"\r\n\r\n"+path,adding?"Install full pack":"Uninstall Taco Bell",
                MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
        }
        working=true;RefreshCommands();percent=0;accent=Mint;status="Checking files";
        message=action=="check"?"This check only reads the installed files.":"Keep the game and editors closed until setup finishes.";
        Invalidate();
        try{
            Action<string,int> update=delegate(string msg,int n){BeginInvoke((Action)delegate{
                if(!working)return;percent=n;status=msg;Invalidate(new Rectangle(U(548+Offset),U(328),U(444),U(58)));
            });};
            string result=await Task.Run(()=>Engine.Run(path,action,update));
            percent=100;message=result;
            status=action=="install"?"Full pack installed":action=="uninstall"?"Originals restored":"Check complete";
        }catch(Exception ex){
            percent=0;status=action=="check"?"Check stopped":"Setup stopped";accent=Pink;
            message=ex.Message;
            if(message.Length>145||message.Contains("\n"))MessageBox.Show(this,message,status,MessageBoxButtons.OK,MessageBoxIcon.Warning);
        }finally{working=false;RefreshCommands();Invalidate();}
    }
}
