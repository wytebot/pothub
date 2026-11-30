import { Icon } from '../ui/Icon';

const launchers=[
 {href:'#/codelab',icon:'code',title:'CodeLab',desc:'Edit code, inspect repositories, stage and review changes.',tag:'Workspace'},
 {href:'#/deployments',icon:'play',title:'Deployments',desc:'Release history, build logs, diagnostics and AI log analysis.',tag:'Ship'},
 {href:'#/forge',icon:'download',title:'Android App Builder',desc:'Build APK/AAB, choose engines and prepare native integrations.',tag:'Build'},
 {href:'#/github-backend',icon:'code',title:'GitHub Environment',desc:'Repository environments, secrets, variables and workflow settings.',tag:'Configure'},
 {href:'#/vercel-backend',icon:'globe',title:'Vercel Backend',desc:'Backend projects, environment and serverless configuration.',tag:'Configure'},
 {href:'#/providers',icon:'key',title:'AI Providers',desc:'Manage provider keys, models and your AI preferences.',tag:'AI'},
 {href:'#/connect',icon:'plug',title:'Connect everything',desc:'Connect accounts and supported developer integrations.',tag:'Integrations'},
 {href:'#/sites',icon:'link',title:'Configured websites',desc:'Saved sites, crawl settings and diagnostics.',tag:'Web'},
 {href:'#/billing',icon:'star',title:'Billing & Premium',desc:'Plans, payment status, usage and account recovery.',tag:'Account'},
];
export function Home(){return <section className="page developer-home">
 <header className="developer-home-head"><div className="developer-home-kicker"><span className="developer-home-orb"/> Developer workspace</div><h1>Build. Ship. Improve.</h1><p>One clean workspace for repositories, deployments, Android builds, integrations and diagnostics.</p><div className="developer-home-actions"><a className="btn primary" href="#/codelab"><Icon name="code" size={17}/> Open CodeLab</a><a className="btn" href="#/deployments"><Icon name="play" size={17}/> View deployments</a></div></header>
 <div className="developer-home-feature"><div className="developer-home-feature-copy"><span className="developer-home-feature-label">YOUR WORKSPACE</span><h2>Keep your project moving</h2><p>Start with code, run a build, deploy and investigate failures without jumping between unrelated pages.</p><a href="#/codelab">Open your coding workspace <Icon name="external-link" size={16}/></a></div><div className="developer-home-feature-art"><div className="developer-home-code"><span>01</span><span>git status</span><b>✓ clean workspace</b><span>02</span><span>npm run build</span><b>✓ checks complete</b><span>03</span><span>deploy --production</span><b className="live">● ready to ship</b></div></div></div>
 <div className="developer-home-section-head"><div><h2>Workspace tools</h2><p>Open a dedicated workspace. Pages stay focused on their task.</p></div></div>
 <div className="developer-home-grid">{launchers.map(c=><a className="developer-home-card" href={c.href} key={c.href}><span className="developer-home-icon"><Icon name={c.icon as any} size={21}/></span><div className="developer-home-copy"><span className="developer-home-tag">{c.tag}</span><h2>{c.title}</h2><p>{c.desc}</p></div><Icon name="external-link" size={17}/></a>)}</div>
 <div className="developer-home-tip"><div><Icon name="key" size={20}/><strong>Designed to keep work safe</strong></div><p>Changes remain reviewable, repair bundles are manual, and your tools are grouped into dedicated pages instead of crowded into one screen.</p></div>
 </section>}
