import Link from 'next/link';
// next/link client-side navigation; the layout (nav + main) stays, the page inside <main> changes
export default function NavLayout({ children }) {
  return (<><nav><Link id="l1" href="/nx/nav/p1">p1</Link> <Link id="l2" href="/nx/nav/p2">p2</Link></nav>
    <main id="main">{children}</main></>);
}
