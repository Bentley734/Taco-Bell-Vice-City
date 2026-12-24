#![allow(dead_code)]
#[path="../../../../tools/ttpf-viewer/src/bcn.rs"] mod bcn;
#[path="../../../../tools/ttpf-viewer/src/bc6h.rs"] mod bc6h;
#[path="../../../../tools/ttpf-viewer/src/layout.rs"] mod layout;
#[path="../../../../tools/ttpf-viewer/src/tile.rs"] mod tile;
#[path="../../../../src/pack.rs"] mod pack;
#[path="../../../../src/encode.rs"] mod encode;

#[path="../../../../src/inks.rs"] mod inks;

mod world;

use pack::Pack;
use tile::Tile;
use bcn::{Fmt,Rgba};
use std::env;


struct Tex { fmt:Fmt, dx:usize, start:usize, tile:Tile, chain:layout::Chain }
impl Tex {
 fn load(f:&Pack,idx:usize)->Option<Self>{
  let r=&f.records()[idx*16..][..16];
  let word=|i|u32::from_le_bytes(r[i..i+4].try_into().unwrap()) as usize;
  let (a,b)=(word(0),word(4));
  let (w,h,dx,m)=((a&16383)+1,((a>>14)&16383)+1,(b>>3)&127,(a>>28)+(b&7));
  if ((b>>10)&2047)>0 || (b>>21)&3!=1 || (b>>24)&15>3{return None}
  let fmt=match dx {71|72=>Fmt::BC1, 77|78=>Fmt::BC3,80=>Fmt::BC4,83=>Fmt::BC5,98|99=>Fmt::BC7,28=>Fmt::RGBA8,91=>Fmt::BGRA8,_=>return None};
  let tile=if (b>>24)&15==0{Tile::T64K}else{Tile::T4K};
  let chain=layout::chain(fmt,tile,w,h,m)?;
  Some(Self{fmt,dx,start:(word(8)&0x1fffff)<<12,tile,chain})
 }
 fn read(&self,f:&Pack,mip:usize)->Rgba {
  let p=&self.chain.levels[mip];
  let d=f.read(self.start+p.off,p.len);
  let lin=bcn::linear(&d,self.fmt,p.pw,p.ph,self.tile).unwrap();
  bcn::decode_linear(&lin,self.fmt,p.pw,p.ph).unwrap().crop_at(p.ox,p.oy,p.w,p.h)
 }
 fn thumb(&self,f:&Pack,n:usize)->Rgba {
  let i=self.chain.levels.iter().rposition(|p|p.w.max(p.h)>=n).unwrap_or(0);
  self.read(f,i).thumbnail(n)
 }
}
mod bake; fn main(){bake::run()}

