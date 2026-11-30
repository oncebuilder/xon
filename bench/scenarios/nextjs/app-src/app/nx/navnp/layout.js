import Link from 'next/link';
// next/link client-side navigation; the layout (nav + main) stays, the page inside <main> changes
export default function NavLayout({ children }) {
  return (<><nav><Link id="l1" href="/nx/navnp/p1" prefetch={false}>p1</Link> <Link id="l2" href="/nx/navnp/p2" prefetch={false}>p2</Link></nav>
    <main id="main">{children}</main></>);
}
