import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {embedded} from '../scripts/embedded.js'
import {SMTPServer} from 'smtp-server'
const stop=await embedded(true)
const messages:string[]=[]
const smtp=new SMTPServer({disabledCommands:['AUTH','STARTTLS'],onData(stream,_,done){
 let body=''
 stream.on('data',d=>body+=d)
 stream.on('end',()=>{messages.push(body);done()})
}})
smtp.listen(25256,'127.0.0.1')
Object.assign(process.env,{PORT:'3037',HOST:'127.0.0.1',APP_ORIGIN:'http://127.0.0.1:3037',SEED:'true',SMTP_URL:'smtp://127.0.0.1:25256',MAIL_FROM:'campus@example.org'})
const {shutdown}=await import('../server/main.js')
const {db}=await import('../server/db.js')
try{
 await db.query('TRUNCATE users,bookings,audit,mail,sessions RESTART IDENTITY')
 const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true})
 try{
 const page=await browser.newPage()
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(7000)
 await page.goto(process.env.APP_ORIGIN!)
 await page.getByText('New here?',{exact:false}).click()
 await page.getByLabel('Full name').fill('Sky Morgan')
 await page.getByLabel('Email address').fill('sky@example.org')
 await page.getByLabel('Password').fill('campus integration test')
 await page.getByText('Create account',{exact:true}).last().click()
 await page.getByText('Live updates').waitFor()
 await page.getByText('Robotics Lab').click()
 await page.locator('input[type=date]').fill(new Date(Date.now()+172800000).toISOString().slice(0,10))
 await page.locator('input[type=time]').fill('13:00')
 await page.getByText('Confirm booking').click()
 await page.getByText('Reservation confirmed').waitFor()
 await page.getByText('My bookings').first().click()
 await page.getByText('Cancel',{exact:true}).waitFor()
 await page.setViewportSize({width:390,height:844})
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 page.on('dialog',d=>d.accept())
 await page.getByText('Cancel',{exact:true}).click()
 await page.getByText(/#\d+ · cancelled/).waitFor()
 await page.getByText('Explore').click()
 await page.getByText('Robotics Lab').waitFor()
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.getByText('Sign out').click()
 await page.getByText('Welcome back').waitFor()
 await (await import('../server/services.js')).tick()
 assert.equal(messages.length,2)
 assert.deepEqual(errors,[])
 console.log('Browser, mobile width, WebSocket connection, registration, booking, cancellation, logout and 2 SMTP deliveries passed')
 }finally{await browser.close()}
}finally{smtp.close();await shutdown();await stop()}
