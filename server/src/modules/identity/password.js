import bcrypt from 'bcrypt';

const COST = 10;

export function hashPassword(password) {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}
