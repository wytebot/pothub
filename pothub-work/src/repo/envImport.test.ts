import { describe,expect,it } from 'vitest';
import { parseEnvText } from './envImport';
describe('.env import parser',()=>{
 it('parses assignments, export prefixes, quotes and comments',()=>expect(parseEnvText('# skip\nAPP_ENV=prod\nexport URL="https://example.test"\nPASSWORD=\'a b\'')).toEqual({entries:[{name:'APP_ENV',value:'prod'},{name:'URL',value:'https://example.test'},{name:'PASSWORD',value:'a b'}],invalidLines:[]}));
 it('returns line numbers for malformed lines without silently dropping them',()=>expect(parseEnvText('A=1\nBAD LINE\nB=2')).toEqual({entries:[{name:'A',value:'1'},{name:'B',value:'2'}],invalidLines:[2]}));
});
