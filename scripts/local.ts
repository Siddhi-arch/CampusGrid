import {embedded} from './embedded.js'
await embedded()
process.env.SEED='true'
if(process.argv.includes('--account')){
 const {setup,db}=await import('../server/db.js')
 await setup(true)
 await (await import('../server/account.js')).account()
 await db.end()
}else await import('../server/main.js')
