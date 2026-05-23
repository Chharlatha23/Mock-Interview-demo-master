import { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('mock_user');
    return saved ? JSON.parse(saved) : null;
  });

  const signup = (name, email, dob) => {
    if (!email.endsWith('@nec.edu.in')) {
      return { success: false, error: 'Candidate email must end with @nec.edu.in' };
    }
    const db = JSON.parse(localStorage.getItem('mock_db_candidates') || '[]');
    if (db.some(c => c.email === email)) {
      return { success: false, error: 'Account already exists for this email.' };
    }
    db.push({ name, email, dob });
    localStorage.setItem('mock_db_candidates', JSON.stringify(db));
    
    // Return success without logging the user in automatically
    return { success: true };
  };

  const login = (email, password, role) => {
    // Validation for Interviewer
    if (role === 'interviewer') {
      if (email === 'admin@mock.ai' && password === 'admin') {
        const userData = { email, name: 'Admin User', role: 'interviewer' };
        setUser(userData);
        localStorage.setItem('mock_user', JSON.stringify(userData));
        return { success: true };
      }
      return { success: false, error: 'Invalid credentials. Use admin@mock.ai / admin' };
    }
    
    // Validation for Candidate
    if (role === 'candidate') {
      if (!email.endsWith('@nec.edu.in')) {
        return { success: false, error: 'Candidate email must end with @nec.edu.in' };
      }
      if (!password) {
        return { success: false, error: 'Date of Birth is required' };
      }
      
      const db = JSON.parse(localStorage.getItem('mock_db_candidates') || '[]');
      const foundCandidate = db.find(c => c.email === email && c.dob === password);
      
      if (!foundCandidate) {
        return { success: false, error: 'Invalid credentials. Please sign up first or check DOB.' };
      }

      const userData = { email, name: foundCandidate.name, role: 'candidate' };
      setUser(userData);
      localStorage.setItem('mock_user', JSON.stringify(userData));
      return { success: true };
    }
    
    return { success: false, error: 'Unknown role' };
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('mock_user');
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, signup }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
