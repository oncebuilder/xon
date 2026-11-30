import { Fragment } from '../../../../components/bench';
export const dynamicParams = false;
export function generateStaticParams() { return [{ p: 'p1' }, { p: 'p2' }]; }
export default async function Page({ params }) { const { p } = await params; return <Fragment name={p} />; }
