export const metadata = { title: 'bench nextjs' };
export default function RootLayout({ children }) {
  return (<html lang="en"><body><div id="app">{children}</div></body></html>);
}
