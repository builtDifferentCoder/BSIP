export type Role = 'user' | 'admin';

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
};

export type AuthError = {
  code: string;
  message: string;
  fields?: { path: string; message: string }[];
};
