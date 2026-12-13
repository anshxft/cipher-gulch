// Draw once at the destination resolution, also used for the smaller indoor broadsheet.
export function telegraphPrint(c: CanvasRenderingContext2D) {
  c.save()
  const ink = '#302820', red = '#943922', paper = '#e0cba4'
  let seed = 1879
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const wash = c.createRadialGradient(125, 155, 48, 115, 175, 246)
  wash.addColorStop(0, '#f1e3c5')
  wash.addColorStop(.8, paper)
  wash.addColorStop(1, '#ad7952')
  c.fillStyle = wash
  c.fillRect(0, 0, 256, 384)
  const box = (x: number,y: number,w: number,h: number,color = ink) => {
    c.fillStyle = color
    c.fillRect(x,y,w,h)
  }
  const label = (str: string,y: number,size: number,width: number,color = ink) => {
    c.font = '900 ' + size + 'px Georgia, "Times New Roman", serif'
    c.fillStyle = color
    c.save()
    c.translate(128,y)
    c.scale(width / c.measureText(str).width,1)
    c.textAlign = 'center'
    c.fillText(str,0,0)
    c.restore()
  }
  c.strokeStyle = ink
  c.lineWidth = 2.5
  c.strokeRect(9,9,238,366)
  c.lineWidth = 1
  c.strokeRect(13,13,230,358)
  for (const x of [13,235]) for (const y of [13,363]) box(x,y,8,8)
  label('SILVER CREEK   •   EST. 1879',34,14,195)
  box(21,41,214,2)
  label('ZAMA',117,96,210,red)
  label('ZAMA',114,96,210)
  box(21,126,214,25,red)
  label('PRIVATE TELEGRAPH',144,17,197,'#fff0cf')
  c.save()
  c.beginPath()
  c.rect(21,155,214,117)
  c.clip()
  c.fillStyle = red
  c.beginPath()
  c.arc(151,197,28,0,2*Math.PI)
  c.fill()
  for (let y=192;y<229;y+=4) box(120,y,62,1.2,paper)
  // Hatched mountains and a line of poles receding into the valley.
  for (let x=21;x<235;x++) {
    const top = Math.min(178+Math.abs(x-83)*.82,193+Math.abs(x-204)*.65,216+Math.abs(x-41)*.6)+rand()*4
    box(x,top,1,245-top,paper)
    box(x,top,1,1+rand()*2)
    if(x%3===0) for(let k=0;k<10;k++) box(x-k,top+4+2*k,1,2, x>83 && x<160 ? '#715b45':'#a48b6c')
    const ridge = 233+12*Math.sin(x*.042+2)-rand()*7
    box(x,ridge,1,273-ridge)
    if(x%3===0) box(x,ridge-8*rand(),1,9)
  }
  for (const [x,y,w] of [[52,166,6],[112,211,3],[151,229,2],[177,237,1]]) {
    box(x,y,w,272-y)
    for(const dy of [1,2]) box(x-2.6*w,y+dy*w*1.7,6*w,w*.55)
  }
  for(const offset of [-8,0,8]) {
    c.beginPath()
    c.moveTo(20,159+offset)
    c.lineTo(55,181+offset)
    c.quadraticCurveTo(85,211+offset,113,218+offset*.5)
    c.quadraticCurveTo(135,231,152,233+offset*.25)
    c.lineTo(178,240)
    c.stroke()
  }
  c.restore()
  label('CIPHER GULCH',308,36,214)
  box(21,316,214,2)
  label('MESSAGES IN CIPHER',338,17,205,red)
  label('DAILY SERVICE   •   DEPOT OFFICE',358,12,202)
  for(let i=0;i<6400;i++) box(rand()*256,rand()*384,rand()*2+.2,rand()+.2,i%3?'#623d2224':'#fff1d644')
  c.restore()
}
