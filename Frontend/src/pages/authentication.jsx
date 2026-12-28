import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import ErrorMessage from '../components/ErrorMessage';
import LanguageSelector from '../components/LanguageSelector';
import '../styles/authentication.css';

const Authentication = () => {
  const { t } = useTranslation(['auth', 'common', 'errors']);
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    password: '',
  });
  const [errorKey, setErrorKey] = useState('');
  const [errorText, setErrorText] = useState('');
  const [successKey, setSuccessKey] = useState('');
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { login, register, isAuthenticated } = useAuth();
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    // Redirect if already authenticated
    if (isAuthenticated) {
      navigate('/home');
    }
  }, [isAuthenticated, navigate]);

  const clearFeedback = () => {
    setErrorKey('');
    setErrorText('');
    setSuccessKey('');
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    clearFeedback();
  };

  const validateForm = () => {
    if (isLogin) {
      if (!formData.username || !formData.password) {
        setErrorKey('auth:validation.fillAllFields');
        return false;
      }
    } else {
      if (!formData.name || !formData.username || !formData.password) {
        setErrorKey('auth:validation.fillAllFields');
        return false;
      }
      if (formData.name.trim().length < 2) {
        setErrorKey('auth:validation.nameMinLength');
        return false;
      }
      if (formData.username.trim().length < 3) {
        setErrorKey('auth:validation.usernameMinLength');
        return false;
      }
      if (formData.password.length < 6) {
        setErrorKey('auth:validation.passwordMinLength');
        return false;
      }
      if (!/^[a-zA-Z0-9_]+$/.test(formData.username.trim())) {
        setErrorKey('auth:validation.usernameCharset');
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearFeedback();

    if (!validateForm()) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      if (isLogin) {
        const result = await login(formData.username, formData.password);
        
        if (result.success) {
          setSuccessKey('auth:loginSuccessRedirect');
          redirectTimerRef.current = setTimeout(() => navigate('/home'), 1000);
        } else {
          setErrorText(result.error || t('errors:loginFailed'));
        }
      } else {
        const result = await register(formData.name, formData.username, formData.password);
        
        if (result.success) {
          setSuccessKey('auth:registerSuccessPrompt');
          setIsLogin(true);
          setFormData({ name: '', username: '', password: '' });
        } else {
          setErrorText(result.error || t('errors:registerFailed'));
        }
      }
    } catch (err) {
      setErrorKey('errors:unexpectedError');
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsLogin(!isLogin);
    setFormData({ name: '', username: '', password: '' });
    clearFeedback();
  };

  const displayedError = errorKey ? t(errorKey) : errorText;
  const displayedSuccess = successKey ? t(successKey) : '';

  return (
    <div className="auth-container">
      <div className="auth-box">
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
          <LanguageSelector variant="light" compact />
        </div>
        <div className="auth-header">
          <img src="/apna-logo.svg" alt={t('common:appName')} className="auth-logo" onError={(e) => { e.target.style.display = 'none'; }} />
          <h2>{isLogin ? t('auth:welcomeBack') : t('auth:createAccount')}</h2>
          <p>{isLogin ? t('auth:signInContinue') : t('auth:signUpStart')}</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {!isLogin && (
            <div className="form-group">
              <label htmlFor="name">{t('auth:fullNameLabel')}</label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder={t('auth:fullNamePlaceholder')}
                disabled={loading}
                autoComplete="name"
              />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="username">{t('auth:usernameLabel')}</label>
            <input
              type="text"
              id="username"
              name="username"
              value={formData.username}
              onChange={handleChange}
              placeholder={t('auth:usernamePlaceholder')}
              disabled={loading}
              autoComplete="username"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">{t('auth:passwordLabel')}</label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder={t('auth:passwordPlaceholder')}
              disabled={loading}
              autoComplete={isLogin ? "current-password" : "new-password"}
            />
          </div>

          {displayedError && <ErrorMessage message={displayedError} type="error" onClose={clearFeedback} />}
          {displayedSuccess && <ErrorMessage message={displayedSuccess} type="success" onClose={clearFeedback} />}

          <button 
            type="submit" 
            className="btn btn-primary btn-full"
            disabled={loading}
          >
            {loading ? t('common:pleaseWait') : isLogin ? t('auth:signIn') : t('auth:signUp')}
          </button>
        </form>

        <div className="auth-footer">
          <p>
            {isLogin ? `${t('auth:noAccount')} ` : `${t('auth:haveAccount')} `}
            <button 
              onClick={toggleMode} 
              className="link-button"
              disabled={loading}
            >
              {isLogin ? t('auth:signUp') : t('auth:signIn')}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Authentication;
