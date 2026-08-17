import localFont from 'next/font/local';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';

const manrope = localFont({
  src: './fonts/Manrope.ttf',
  weight: '500 700', // fonte variável — um arquivo cobre a faixa inteira de pesos
  variable: '--font-manrope',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: './fonts/JetBrainsMono.ttf',
  weight: '500 600',
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata = {
  title: 'Foco — capture, organize, revise',
  description: 'Gerenciador de tarefas pessoal, com integração ao Telegram.',
};

export const viewport = {
  themeColor: '#0A0A0A',
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" className={`${manrope.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans text-sm">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
