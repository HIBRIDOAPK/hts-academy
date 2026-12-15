import {buildLight} from '../build-light.mjs'
import {join} from 'node:path'
const env=process.env
if(env.LAB_DB!=='http://127.0.0.1:55321')throw Error('Local only')
await buildLight(join(env.CPU_WORK,'candidate'),env.LAB_DB,env.LAB_ANON)
