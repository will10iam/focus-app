/**
 * A implementação real mora em contexts/AuthContext.jsx agora — este
 * arquivo existe só pra manter funcionando o caminho de import que o
 * resto do app já usa (`import { useAuth } from '@/hooks/useAuth'`), sem
 * precisar tocar em cada arquivo que consome esse hook.
 */
export { useAuth } from '@/contexts/AuthContext';
