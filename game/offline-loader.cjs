// Hand the actual standalone HTML to offline Chromium in pieces. DevTools
// closes its transport if an entire large base64 document is sent at once.
module.exports=async function standalone(page,html){
 const block=4*1024*1024
 await page.evaluate(()=>{window.parts=[]})
 for(let i=0;i<html.length;i+=block)await page.evaluate(s=>{window.parts.push(s)},html.slice(i,i+block))
 await page.evaluate(()=>{
  const html=window.parts.join('')
  delete window.parts
  document.open()
  document.write(html)
  document.close()
 })
}
