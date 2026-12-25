import './globals.css';
export const metadata = { title: 'Zeno' };
export const viewport = { width: 'device-width', initialScale: 1 };
export default function L({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
