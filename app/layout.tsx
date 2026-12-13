import './globals.css';
import { Orbitron, Inter } from 'next/font/google';
import Header from '@/components/Header';
import { CartProvider } from '@/lib/cart';
const display = Orbitron({ subsets: ['latin'], variable: '--font-display' });
const body = Inter({ subsets: ['latin'], variable: '--font-body' });
export const metadata = { title: 'Heritage Thread', description: 'Heritage Thread streetwear' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <CartProvider>
          <Header />
          <main>{children}</main>
          <footer className="px-5 py-10 mt-20 border-t border-white/10 text-xs text-white/40">© Heritage Thread</footer>
        </CartProvider>
      </body>
    </html>
  );
}
