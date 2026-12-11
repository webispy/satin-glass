// A server component (Next.js App Router's default), set up the way the README shows; its theme's words are strings,
// which a server component can pass
import { ThemeProvider, createTheme } from '@satin-glass/react';
import '@satin-glass/react/styles.css';

const theme = createTheme({ locale: 'ko-KR', messages: { unavailable: '측정 안 됨' } });

export default function RootLayout({ children }) {
  return <html lang="ko"><body><ThemeProvider theme={theme}>{children}</ThemeProvider></body></html>;
}
