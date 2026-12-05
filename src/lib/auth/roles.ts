export type UserRole = 'issuer' | 'verifier';

export function getRoleDisplayBadge(role: UserRole): string {
  return role === 'issuer' ? 'Role: Certificate Adder' : 'Role: Document Verifier';
}

export function getRoleFullDescription(role: UserRole): string {
  return role === 'issuer'
    ? 'Certificate / Record Issuer ("Certificate Adder")'
    : 'Document Verifier & Reviewer ("Scanner / Viewer")';
}
