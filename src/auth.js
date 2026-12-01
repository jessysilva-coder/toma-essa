export function validateNewPassword(password, confirmation) {
  if (password.length < 6) throw new Error('A senha deve ter pelo menos 6 caracteres.')
  if (password !== confirmation) throw new Error('As senhas não coincidem. Digite novamente.')
}
