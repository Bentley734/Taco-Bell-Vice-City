use super::*;
use std::{fs,path::Path};

// Pure RDS5/BC1 material bake. Work on the native two-entry palette and
// retain the game's authored coverage, antialiasing and mip layout.
fn rgb(c:u16)->[i32;3]{
 let r=i32::from(c>>11);let g=i32::from((c>>5)&63);let b=i32::from(c&31);
 [(r<<3)|(r>>2),(g<<2)|(g>>4),(b<<3)|(b>>2)]
}
fn classify([r,g,b]:[i32;3])->bool{
 r>g+22 && r>b+16 && b+10>=g && (r-g)>=(g-b).abs()*2
}
fn baked(c:u16,paint:[f64;3])->u16{
 let [r,g,b]=rgb(c);
 if !classify([r,g,b]){return c}
 // Derive existing light and shade from the local red pigment over
 // neutral fabric/metal. Map the peak of the new paint to the old one.
 let gray=(g as f64-(r-g) as f64*0.20).max(0.);
 let k=(r as f64-gray)/179.;
 let quant=|index:usize,range:f64| ((gray+paint[index]*k).clamp(0.,255.)*range/255.).round() as u16;
 (quant(0,31.)<<11)|(quant(1,63.)<<5)|quant(2,31.)
}
fn assign(dst:&mut [u8],paint:[f64;3])->bool{
 let a=u16::from_le_bytes(dst[..2].try_into().unwrap());
 let b=u16::from_le_bytes(dst[2..4].try_into().unwrap());
 let mut x=baked(a,paint);let mut y=baked(b,paint);
 if (a,b)==(x,y){return false}
 if a>b&&x==y {if x&31<31{x+=1}else{y-=1}}
 if (a>b)!=(x>y){
  std::mem::swap(&mut x,&mut y);
  for d in &mut dst[4..8]{
    // Swap the two selected endpoints. On cutout blocks the interpolated
    // midpoint and the transparent index are fixed.
    *d^=if a>b{0x55}else{(!*d>>1)&0x55}
  }
 }
 assert_eq!(a>b,x>y);
 dst[..2].copy_from_slice(&x.to_le_bytes());dst[2..4].copy_from_slice(&y.to_le_bytes());
 true
}
fn preserve(id:usize,x:usize,y:usize)->bool{
 let inside=|l,t,r,b|x>=l&&x<r&&y>=t&&y<b;
 match id {
  4106=>inside(92,336,136,400)||inside(148,196,164,220)||y<280||inside(196,288,256,300),
  11399=>inside(12,458,187,502)||inside(29,122,52,149)||inside(156,340,201,368)||inside(341,279,361,303),
  17639=>inside(408,144,429,186)||inside(73,244,90,274)||inside(30,335,52,357)||inside(174,320,189,343)||inside(36,370,54,388),
  11095=>inside(130,0,173,38)||inside(254,0,292,36)||inside(716,9,771,42)||inside(966,0,1002,45)||inside(863,267,890,287),
  373=>inside(751,271,778,311),
  16225=>inside(346,326,391,379)||inside(362,378,411,433)||inside(416,400,454,433)||inside(0,462,52,510),
  _=>false
 }
}
fn spawn_material(f:&Pack,t:&Tex,id:usize,paint:&image::RgbImage)->Vec<u8>{
 assert!(t.dx==72&&t.fmt==Fmt::BC1);
 let mut data=f.read(t.start,t.chain.size);
 let p=t.chain.levels[0];let w=p.w;let h=p.h;
 let mask=fs::read(format!("{id}.mask")).unwrap();
 assert_eq!(mask.len(),w*h);
 let pixels=t.read(f,0);
 let mut target=vec![false;w*h];let mut foreign=vec![false;w*h];
 let (pw,ph)=paint.dimensions();
 let mut avg=[0.0;3];
 for s in paint.pixels(){for k in 0..3{avg[k]+=s[k] as f64/(pw*ph) as f64}}
 let mut protected=0;
 for i in 0..w*h{
  let v=&pixels.px[4*i..4*i+4];
  let mark=classify([v[0] as i32,v[1] as i32,v[2] as i32])&&v[3]>0;
  if !mark{continue}
  let x=i%w;let y=i/w;
  let pad=|l,t,r,b|x>=l&&x<r&&y>=t&&y<b;
  let isolated=match id {
   4106=>pad(200,476,230,508)||pad(0,335,78,433),
   11399=>true,
   11095=>pad(894,284,921,388),
   373=>pad(768,177,790,236)||pad(571,346,611,406)||pad(455,431,537,452),
   12626=>pad(315,471,352,484)||pad(722,71,759,97)||pad(765,420,813,487),
   _=>false
  };
  if mask[i]>=12||preserve(id,x,y){foreign[i]=true;protected+=1}
  else if isolated{target[i]=true}
  else if mask[i]>=8{foreign[i]=true;protected+=1}
  else if mask[i]&3!=0{target[i]=true}
 }
 let (tw,th,lut)=world::tile_offsets(t);
 let mut counts=vec![];
 for (m,l) in t.chain.levels.iter().enumerate(){
  let stride=l.pw/4/tw;let mut count=0;
  let level=&mut data[l.off..l.off+l.len];
  for y in (0..l.h).step_by(4){for x in (0..l.w).step_by(4){
   let tx=(x+l.ox)/4;let ty=(y+l.oy)/4;
   let at=(ty/th*stride+tx/tw)*tw*th*8+lut[ty%th*tw+tx%tw];
   let dst=&mut level[at..at+8];
   let mut want=0;let mut skip=0;
   let (x0,x1)=(x*w/l.w,(x+4).min(l.w)*w/l.w);
   let (y0,y1)=(y*h/l.h,(y+4).min(l.h)*h/l.h);
   for j in y0..y1{for i in j*w+x0..j*w+x1{
      want+=target[i] as usize;skip+=(foreign[i]||m==0&&mask[i]>=12) as usize
   }}
   if want==0||skip>0{continue}
   let u=(((x0+x1)*pw as usize)/(w*2)) as u32; let v=(((y0+y1)*ph as usize)/(h*2)) as u32;
   let dst_rgb=[115.,44.,140.];
   let tone=std::array::from_fn(|k|dst_rgb[k]*(paint.get_pixel(u,v)[k] as f64/avg[k]).clamp(0.93,1.07));
   if assign(dst,tone){count+=1}
  }}
  counts.push(count);
  if m==0{assert!(count>20)}
 }
 println!("#{id} {}x{} | {} marked, {protected} protected | changed BC1 tiles by level {counts:?}",w,h,target.iter().filter(|&&b|b).count());
 data
}
pub fn run(){
 let a:Vec<String>=env::args().collect();let op=a[1].as_str();
 let f=Pack::open(Path::new(&a[2]));let dst=Path::new(&a[3]);
 let ids:Vec<usize>=a[4].split(',').map(|v|v.parse().unwrap()).collect();
 let all=world::eligible(&f);
 let paint=image::open("purple-material.png").unwrap().into_rgb8();
 let mut edits=vec![];
 for &id in &ids{
  let t=all[id].as_ref().unwrap();
  let data=spawn_material(&f,t,id,&paint);
  edits.push((t.start,data));
 }
 if op=="report"{return}
 assert_eq!(op,"stage");
 f.save_batch(dst,&edits);
 let after=Pack::open(dst);assert_eq!(f.records(),after.records());
 for (&id,(off,bytes)) in ids.iter().zip(&edits){
  let t=all[id].as_ref().unwrap();
  assert!(after.read(*off,bytes.len())==*bytes);
  for m in 0..t.chain.levels.len(){
   let b=t.read(&f,m);let p=t.read(&after,m);
   assert_eq!((p.w,p.h),(b.w,b.h));
   assert!(p.px.chunks_exact(4).zip(b.px.chunks_exact(4)).all(|(x,y)|x[3]==y[3]));
  }
 }
}


