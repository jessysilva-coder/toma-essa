import test from 'node:test'
import assert from 'node:assert/strict'
import { validateNewPassword } from '../src/auth.js'

test('aceita duas senhas iguais com seis ou mais caracteres', () => {
  assert.doesNotThrow(() => validateNewPassword('minha-senha', 'minha-senha'))
})

test('rejeita senhas diferentes antes de chamar o cadastro', () => {
  assert.throws(() => validateNewPassword('minha-senha', 'outra-senha'), /não coincidem/)
})

test('rejeita senha curta', () => {
  assert.throws(() => validateNewPassword('12345', '12345'), /pelo menos 6/)
})
