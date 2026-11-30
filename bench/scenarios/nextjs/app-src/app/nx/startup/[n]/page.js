import { Buttons } from '../../../../components/bench';
export const dynamicParams = false;
export function generateStaticParams() { return [{ n: '1000' }, { n: '10000' }]; }
export default async function Page({ params }) { const { n } = await params; return <div id="root"><Buttons n={+n} /></div>; }
