/* Ligação ao Firebase (contas + base de dados). Não precisa de alterar. */
import { firebaseConfig, ADMIN_EMAILS, REGIAO_FUNCOES } from "./config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

export * from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
export * from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const configurado =
  !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("COLE");

let auth = null, db = null, funcoes = null;
if (configurado) {
  const app = initializeApp(firebaseConfig);
  funcoes = getFunctions(app, REGIAO_FUNCOES);
  auth = getAuth(app);
  auth.languageCode = "pt";
  db = getFirestore(app);
}
export { auth, db };

/** Chama uma função do servidor (Cloud Functions) e devolve a resposta. */
export async function chamar(nome, dados) {
  const r = await httpsCallable(funcoes, nome)(dados);
  return r.data;
}

const admins = ADMIN_EMAILS.map(e => e.trim().toLowerCase());
export const eAdmin = u =>
  !!u && u.emailVerified && admins.includes((u.email || "").toLowerCase());

/** Chama cb(utilizador|null) sempre que o estado de sessão muda. */
export function aoMudarSessao(cb) {
  if (!configurado) { cb(null); return () => {}; }
  return onAuthStateChanged(auth, cb);
}

/** Traduz os erros mais comuns do Firebase para português. */
export function erroPT(e) {
  const c = (e && e.code) || "";
  const m = {
    "auth/email-already-in-use": "Já existe uma conta com este e-mail. Experimente entrar.",
    "auth/invalid-email": "O e-mail não é válido.",
    "auth/invalid-credential": "E-mail ou palavra-passe incorretos.",
    "auth/wrong-password": "E-mail ou palavra-passe incorretos.",
    "auth/user-not-found": "E-mail ou palavra-passe incorretos.",
    "auth/missing-password": "Indique a palavra-passe.",
    "auth/weak-password": "A palavra-passe deve ter pelo menos 6 caracteres.",
    "auth/too-many-requests": "Demasiadas tentativas. Aguarde uns minutos e tente de novo.",
    "auth/network-request-failed": "Sem ligação à internet. Verifique a ligação e tente de novo.",
    "permission-denied": "Sem permissão para esta operação.",
    "unavailable": "Serviço temporariamente indisponível. Tente de novo.",
    "functions/unauthenticated": "A sessão terminou. Entre de novo na sua conta."
  };
  if (m[c]) return m[c];
  // mensagens escritas pelo servidor (já em português)
  if (c.startsWith("functions/") && e.message && !/^(internal|INTERNAL)$/.test(e.message)) return e.message;
  return "Ocorreu um erro. Tente novamente.";
}
