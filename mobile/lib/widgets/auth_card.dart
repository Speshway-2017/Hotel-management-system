import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../core/utils/input_validators.dart';

enum AuthMode { login, register, forgot, otp, reset }

typedef AuthSubmitCallback = Future<void> Function({
  String name,
  String email,
  String mobile,
  String password,
  String confirmPassword,
  String otp,
});

class AuthCard extends StatefulWidget {
  final AuthMode mode;
  final String? title;
  final String? subtitle;
  final String? initialEmail;
  final String? initialOtp;
  final Widget? footer;
  final Widget? extraContent;
  final AuthSubmitCallback onSubmit;
  final VoidCallback? onResendOtp;
  final VoidCallback? onNavigateToRegister;
  final VoidCallback? onNavigateToLogin;
  final VoidCallback? onNavigateToForgot;
  final VoidCallback? onContinueAsGuest;

  const AuthCard({
    super.key,
    required this.mode,
    this.title,
    this.subtitle,
    this.initialEmail,
    this.initialOtp,
    this.footer,
    this.extraContent,
    required this.onSubmit,
    this.onResendOtp,
    this.onNavigateToRegister,
    this.onNavigateToLogin,
    this.onNavigateToForgot,
    this.onContinueAsGuest,
  });

  @override
  State<AuthCard> createState() => _AuthCardState();
}

class _AuthCardState extends State<AuthCard> {
  final _formKey = GlobalKey<FormState>();
  late TextEditingController _nameController;
  late TextEditingController _emailController;
  late TextEditingController _mobileController;
  late TextEditingController _passwordController;
  late TextEditingController _confirmPasswordController;
  late TextEditingController _otpController;

  bool _showPassword = false;
  bool _showConfirmPassword = false;
  bool _isLoading = false;
  String? _errorMessage;
  String? _successMessage;

  String? _nameError;
  String? _emailError;
  String? _mobileError;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController();
    _emailController = TextEditingController(text: widget.initialEmail ?? '');
    _mobileController = TextEditingController();
    _passwordController = TextEditingController();
    _confirmPasswordController = TextEditingController();
    _otpController = TextEditingController(text: widget.initialOtp ?? '');
  }

  @override
  void didUpdateWidget(covariant AuthCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.mode != widget.mode) {
      _errorMessage = null;
      _successMessage = null;
      _isLoading = false;
      if (widget.initialEmail != null && widget.initialEmail!.isNotEmpty) {
        _emailController.text = widget.initialEmail!;
      }
      if (widget.initialOtp != null && widget.initialOtp!.isNotEmpty) {
        _otpController.text = widget.initialOtp!;
      }
      _passwordController.clear();
      _confirmPasswordController.clear();
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _mobileController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  void setError(String? error) {
    if (mounted) {
      setState(() {
        _errorMessage = error;
        _successMessage = null;
      });
    }
  }

  void setSuccess(String? success) {
    if (mounted) {
      setState(() {
        _successMessage = success;
        _errorMessage = null;
      });
    }
  }

  String get _defaultTitle {
    switch (widget.mode) {
      case AuthMode.login:
        return 'Welcome back';
      case AuthMode.register:
        return 'Create Account';
      case AuthMode.forgot:
        return 'Reset Password';
      case AuthMode.otp:
        return 'Verify OTP';
      case AuthMode.reset:
        return 'New Password';
    }
  }

  String get _defaultSubtitle {
    switch (widget.mode) {
      case AuthMode.login:
        return 'Sign in to your property workspace.';
      case AuthMode.register:
        return 'Book faster, unlock member rates and manage stays.';
      case AuthMode.forgot:
        return "We'll send a one-time link to your registered email.";
      case AuthMode.otp:
        return 'Enter the 6-digit verification code sent to you.';
      case AuthMode.reset:
        return 'Create a new password for your account.';
    }
  }

  String get _buttonText {
    switch (widget.mode) {
      case AuthMode.login:
        return 'Sign In';
      case AuthMode.register:
        return 'Create Account';
      case AuthMode.forgot:
        return 'Send Reset Link';
      case AuthMode.otp:
        return 'Verify Code';
      case AuthMode.reset:
        return 'Reset Password';
    }
  }

  bool _validateInputs() {
    setError(null);

    if (widget.mode == AuthMode.otp) {
      if (_otpController.text.trim().length < 6) {
        setError('Enter a valid 6-digit verification code');
        return false;
      }
      return true;
    }

    if (widget.mode == AuthMode.reset) {
      if (_passwordController.text.length < 6) {
        setError('Password must be at least 6 characters');
        return false;
      }
      if (_passwordController.text != _confirmPasswordController.text) {
        setError('Passwords do not match');
        return false;
      }
      return true;
    }

    // Name validation
    if (widget.mode == AuthMode.register) {
      final nameErr = InputValidators.validateName(_nameController.text, fieldName: 'Full Name');
      if (nameErr != null) {
        setError(nameErr);
        setState(() => _nameError = nameErr);
        return false;
      }
    }

    // Email validation
    final email = _emailController.text.trim();
    if (widget.mode == AuthMode.login || widget.mode == AuthMode.register || widget.mode == AuthMode.forgot) {
      final emailErr = InputValidators.validateEmail(email);
      if (emailErr != null) {
        setError(emailErr);
        setState(() => _emailError = emailErr);
        return false;
      }
    }

    // Mobile validation
    if (widget.mode == AuthMode.register) {
      final phoneErr = InputValidators.validatePhone(_mobileController.text);
      if (phoneErr != null) {
        setError(phoneErr);
        setState(() => _mobileError = phoneErr);
        return false;
      }
    }

    if (widget.mode != AuthMode.forgot && _passwordController.text.length < 6) {
      setError('Password must be at least 6 characters');
      return false;
    }

    return true;
  }

  Future<void> _handleSubmit() async {
    if (!_validateInputs()) return;

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      await widget.onSubmit(
        name: _nameController.text.trim(),
        email: _emailController.text.trim(),
        mobile: _mobileController.text.trim(),
        password: _passwordController.text,
        confirmPassword: _confirmPasswordController.text,
        otp: _otpController.text.trim(),
      );
    } catch (e) {
      setError(e.toString().replaceAll('Exception: ', ''));
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Widget _buildWebStyledInputField({
    required TextEditingController controller,
    required String placeholder,
    IconData? prefixIcon,
    TextInputType keyboardType = TextInputType.text,
    bool obscureText = false,
    bool hasToggle = false,
    bool isToggled = false,
    VoidCallback? onTogglePressed,
    int? maxLength,
    TextAlign textAlign = TextAlign.start,
    TextStyle? customTextStyle,
    TextInputAction textInputAction = TextInputAction.next,
    void Function(String)? onSubmitted,
    void Function(String)? onChanged,
    String? errorText,
  }) {
    return Focus(
      child: Builder(
        builder: (context) {
          final isFocused = Focus.of(context).hasFocus;
          final hasError = errorText != null && errorText.isNotEmpty;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                height: 52,
                decoration: BoxDecoration(
                  color: isFocused ? Colors.white : const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: hasError
                        ? const Color(0xFFDC2626)
                        : (isFocused ? const Color(0xFF2563EB) : const Color(0xFFE2E8F0)),
                    width: isFocused || hasError ? 1.6 : 1.0,
                  ),
                ),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    if (prefixIcon != null)
                      Positioned(
                        left: 14,
                        child: Icon(
                          prefixIcon,
                          size: 18,
                          color: isFocused
                              ? const Color(0xFF2563EB)
                              : const Color(0xFF94A3B8),
                        ),
                      ),
                    TextField(
                      controller: controller,
                      keyboardType: keyboardType,
                      obscureText: obscureText,
                      maxLength: maxLength,
                      textAlign: textAlign,
                      textInputAction: textInputAction,
                      onSubmitted: onSubmitted,
                      onChanged: onChanged,
                      style: customTextStyle ??
                          GoogleFonts.inter(
                            fontSize: 14,
                            color: const Color(0xFF0D1B2A),
                            fontWeight: FontWeight.w500,
                          ),
                      decoration: InputDecoration(
                        hintText: placeholder,
                        hintStyle: GoogleFonts.inter(
                          fontSize: 13.5,
                          color: const Color(0xFF98A2B3),
                          fontWeight: FontWeight.w400,
                        ),
                        isDense: true,
                        filled: false,
                        fillColor: Colors.transparent,
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        disabledBorder: InputBorder.none,
                        errorBorder: InputBorder.none,
                        focusedErrorBorder: InputBorder.none,
                        contentPadding: EdgeInsets.only(
                          left: prefixIcon != null ? 42 : 16,
                          right: hasToggle ? 44 : 16,
                          top: 13,
                          bottom: 13,
                        ),
                        counterText: '',
                      ),
                    ),
                    if (hasToggle)
                      Positioned(
                        right: 14,
                        child: GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: onTogglePressed,
                          child: Padding(
                            padding: const EdgeInsets.all(4.0),
                            child: Icon(
                              isToggled ? Icons.visibility_off_outlined : Icons.visibility_outlined,
                              size: 16,
                              color: const Color(0x660D1B2A),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              if (hasError) ...[
                const SizedBox(height: 5),
                Padding(
                  padding: const EdgeInsets.only(left: 14),
                  child: Row(
                    children: [
                      const Icon(Icons.error_outline_rounded, color: Color(0xFFDC2626), size: 13),
                      const SizedBox(width: 5),
                      Expanded(
                        child: Text(
                          errorText,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFFDC2626),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          );
        },
      ),
    );
  }

  Widget _buildDefaultFooter() {
    switch (widget.mode) {
      case AuthMode.login:
        return Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              'New to Hour Stay? ',
              style: GoogleFonts.inter(
                fontSize: 12.5,
                color: const Color(0xFF667085),
              ),
            ),
            GestureDetector(
              onTap: widget.onNavigateToRegister ??
                  () => Navigator.of(context).pushNamed('/register'),
              child: Text(
                'Create an account',
                style: GoogleFonts.inter(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: const Color(0xFF2563EB),
                ),
              ),
            ),
          ],
        );
      case AuthMode.register:
        return Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              'Already registered? ',
              style: GoogleFonts.inter(
                fontSize: 12.5,
                color: const Color(0xFF667085),
              ),
            ),
            GestureDetector(
              onTap: widget.onNavigateToLogin ??
                  () => Navigator.of(context).pop(),
              child: Text(
                'Sign in',
                style: GoogleFonts.inter(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: const Color(0xFF2563EB),
                ),
              ),
            ),
          ],
        );
      case AuthMode.forgot:
        return Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              'Remembered it? ',
              style: GoogleFonts.inter(
                fontSize: 12.5,
                color: const Color(0xFF667085),
              ),
            ),
            GestureDetector(
              onTap: widget.onNavigateToLogin ??
                  () => Navigator.of(context).pop(),
              child: Text(
                'Back to sign in',
                style: GoogleFonts.inter(
                  fontSize: 12.5,
                  fontWeight: FontWeight.bold,
                  color: const Color(0xFF5B21B6),
                  decoration: TextDecoration.underline,
                ),
              ),
            ),
          ],
        );
      case AuthMode.otp:
        return Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              "Didn't receive code? ",
              style: GoogleFonts.inter(
                fontSize: 12.5,
                color: const Color(0xFF667085),
              ),
            ),
            GestureDetector(
              onTap: widget.onNavigateToLogin ??
                  () => Navigator.of(context).pop(),
              child: Text(
                'Back to sign in',
                style: GoogleFonts.inter(
                  fontSize: 12.5,
                  fontWeight: FontWeight.bold,
                  color: const Color(0xFF5B21B6),
                  decoration: TextDecoration.underline,
                ),
              ),
            ),
          ],
        );
      case AuthMode.reset:
        return Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              'Remembered your old password? ',
              style: GoogleFonts.inter(
                fontSize: 12.5,
                color: const Color(0xFF667085),
              ),
            ),
            GestureDetector(
              onTap: widget.onNavigateToLogin ??
                  () => Navigator.of(context).pop(),
              child: Text(
                'Back to sign in',
                style: GoogleFonts.inter(
                  fontSize: 12.5,
                  fontWeight: FontWeight.bold,
                  color: const Color(0xFF5B21B6),
                  decoration: TextDecoration.underline,
                ),
              ),
            ),
          ],
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 460),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Centered Brand Lockup
          Center(
            child: Column(
              children: [
                Container(
                  width: 68,
                  height: 68,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: const Color(0xFFDBEAFE), width: 1.2),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x142563EB),
                        blurRadius: 14,
                        offset: Offset(0, 5),
                      ),
                    ],
                  ),
                  padding: const EdgeInsets.all(12),
                  child: Image.asset(
                    'assets/logo.png',
                    fit: BoxFit.contain,
                    errorBuilder: (context, error, stackTrace) => const Icon(
                      Icons.hotel_rounded,
                      size: 32,
                      color: Color(0xFF0D1B2A),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                RichText(
                  textAlign: TextAlign.center,
                  text: TextSpan(
                    children: [
                      TextSpan(
                        text: 'Hour ',
                        style: GoogleFonts.outfit(
                          fontSize: 24,
                          fontWeight: FontWeight.w800,
                          color: const Color(0xFF0D1B2A),
                          letterSpacing: -0.3,
                        ),
                      ),
                      TextSpan(
                        text: 'Stay',
                        style: GoogleFonts.outfit(
                          fontSize: 24,
                          fontWeight: FontWeight.w800,
                          color: const Color(0xFF2563EB),
                          letterSpacing: -0.3,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Flexible Hourly Stays',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: const Color(0xFF64748B),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 26),

          // Title
          Text(
            widget.title ?? _defaultTitle,
            textAlign: TextAlign.center,
            style: GoogleFonts.outfit(
              fontSize: 28,
              fontWeight: FontWeight.w700,
              color: const Color(0xFF0D1B2A),
              height: 1.15,
              letterSpacing: -0.5,
            ),
          ),

          const SizedBox(height: 8),

          // Subtitle
          Text(
            widget.subtitle ?? _defaultSubtitle,
            textAlign: TextAlign.center,
            style: GoogleFonts.inter(
              fontSize: 14,
              color: const Color(0xFF64748B),
              height: 1.45,
            ),
          ),

              // Success Notice
              if (_successMessage != null) ...[
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFDCFCE7),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFF86EFAC)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.check_circle_rounded, color: Color(0xFF2E7D32), size: 18),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _successMessage!,
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: const Color(0xFF2E7D32),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              // Error Notice
              if (_errorMessage != null) ...[
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEE2E2),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.error_outline_rounded, color: Color(0xFFC62828), size: 18),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _errorMessage!,
                          style: GoogleFonts.inter(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: const Color(0xFFC62828),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              const SizedBox(height: 20),

              // Form Elements
              Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Name Field (Register Mode)
                    if (widget.mode == AuthMode.register) ...[
                      _buildWebStyledInputField(
                        controller: _nameController,
                        placeholder: 'Full Name',
                        prefixIcon: Icons.person_outline_rounded,
                        keyboardType: TextInputType.name,
                        errorText: _nameError,
                        onChanged: (val) {
                          setState(() {
                            if (RegExp(r'\d').hasMatch(val)) {
                              _nameError = 'Name must contain letters only; numbers are not allowed';
                            } else {
                              _nameError = null;
                            }
                            if (_errorMessage != null) _errorMessage = null;
                          });
                        },
                      ),
                      const SizedBox(height: 16),
                    ],

                    // Email Field (Login, Register, Forgot)
                    if (widget.mode == AuthMode.login ||
                        widget.mode == AuthMode.register ||
                        widget.mode == AuthMode.forgot) ...[
                      _buildWebStyledInputField(
                        controller: _emailController,
                        placeholder: 'Email address',
                        prefixIcon: Icons.email_outlined,
                        keyboardType: TextInputType.emailAddress,
                        errorText: _emailError,
                        onChanged: (val) {
                          setState(() {
                            if (val.contains(' ')) {
                              _emailError = 'Email cannot contain spaces';
                            } else if (val.contains('@') && val.contains('.')) {
                              _emailError = InputValidators.validateEmail(val, required: false);
                            } else {
                              _emailError = null;
                            }
                            if (_errorMessage != null) _errorMessage = null;
                          });
                        },
                      ),
                      const SizedBox(height: 16),
                    ],

                    // Mobile Field (Register Mode)
                    if (widget.mode == AuthMode.register) ...[
                      _buildWebStyledInputField(
                        controller: _mobileController,
                        placeholder: 'Mobile Number',
                        prefixIcon: Icons.phone_outlined,
                        keyboardType: TextInputType.phone,
                        errorText: _mobileError,
                        onChanged: (val) {
                          setState(() {
                            if (RegExp(r'[a-zA-Z]').hasMatch(val)) {
                              _mobileError = 'Phone number must contain numbers only; letters are not allowed';
                            } else if (val.replaceAll(RegExp(r'\D'), '').length > 10) {
                              _mobileError = 'Mobile/Phone number must be 10 digits only';
                            } else {
                              _mobileError = null;
                            }
                            if (_errorMessage != null) _errorMessage = null;
                          });
                        },
                      ),
                      const SizedBox(height: 16),
                    ],

                    // OTP Field (OTP Mode)
                    if (widget.mode == AuthMode.otp) ...[
                      _buildWebStyledInputField(
                        controller: _otpController,
                        placeholder: '• • • • • •',
                        keyboardType: TextInputType.number,
                        maxLength: 6,
                        textAlign: TextAlign.center,
                        customTextStyle: GoogleFonts.inter(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 8,
                          color: const Color(0xFF0D1B2A),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Center(
                        child: TextButton(
                          onPressed: widget.onResendOtp,
                          style: TextButton.styleFrom(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                            minimumSize: Size.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          child: Text(
                            'Resend OTP Code',
                            style: GoogleFonts.inter(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: const Color(0xFF0099FF),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                    ],

                    // Password Field (Login, Register)
                    if (widget.mode == AuthMode.login || widget.mode == AuthMode.register) ...[
                      _buildWebStyledInputField(
                        controller: _passwordController,
                        placeholder: 'Password',
                        prefixIcon: Icons.lock_outline_rounded,
                        obscureText: !_showPassword,
                        hasToggle: true,
                        isToggled: _showPassword,
                        onTogglePressed: () => setState(() => _showPassword = !_showPassword),
                      ),
                      if (widget.mode == AuthMode.login) ...[
                        const SizedBox(height: 10),
                        Align(
                          alignment: Alignment.centerRight,
                          child: GestureDetector(
                            onTap: widget.onNavigateToForgot ??
                                () {
                                  Navigator.of(context).pushNamed('/forgot-password');
                                },
                            child: Text(
                              'Forgot password?',
                              style: GoogleFonts.inter(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                                color: const Color(0xFF2563EB),
                              ),
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),
                    ],

                    // Terms & Conditions and Privacy Policy notice for Sign Up (Register Mode)
                    if (widget.mode == AuthMode.register) ...[
                      Padding(
                        padding: const EdgeInsets.fromLTRB(4, 0, 4, 14),
                        child: Text.rich(
                          TextSpan(
                            text: 'By continuing, you agree to our ',
                            style: GoogleFonts.inter(
                              fontSize: 11.5,
                              color: const Color(0xFF667085),
                              height: 1.45,
                            ),
                            children: [
                              WidgetSpan(
                                alignment: PlaceholderAlignment.baseline,
                                baseline: TextBaseline.alphabetic,
                                child: GestureDetector(
                                  onTap: () => _showTermsModal(context),
                                  child: Text(
                                    'Terms & Conditions',
                                    style: GoogleFonts.inter(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w700,
                                      color: const Color(0xFF5B21B6),
                                      decoration: TextDecoration.underline,
                                    ),
                                  ),
                                ),
                              ),
                              const TextSpan(text: ' and '),
                              WidgetSpan(
                                alignment: PlaceholderAlignment.baseline,
                                baseline: TextBaseline.alphabetic,
                                child: GestureDetector(
                                  onTap: () => _showPrivacyModal(context),
                                  child: Text(
                                    'Privacy Policy',
                                    style: GoogleFonts.inter(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w700,
                                      color: const Color(0xFF5B21B6),
                                      decoration: TextDecoration.underline,
                                    ),
                                  ),
                                ),
                              ),
                              const TextSpan(text: '.'),
                            ],
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],

                    // Reset Password Fields (Reset Mode)
                    if (widget.mode == AuthMode.reset) ...[
                      _buildWebStyledInputField(
                        controller: _passwordController,
                        placeholder: 'New Password',
                        obscureText: !_showPassword,
                        hasToggle: true,
                        isToggled: _showPassword,
                        onTogglePressed: () => setState(() => _showPassword = !_showPassword),
                      ),
                      const SizedBox(height: 16),
                      _buildWebStyledInputField(
                        controller: _confirmPasswordController,
                        placeholder: 'Confirm New Password',
                        obscureText: !_showConfirmPassword,
                        hasToggle: true,
                        isToggled: _showConfirmPassword,
                        onTogglePressed: () => setState(() => _showConfirmPassword = !_showConfirmPassword),
                      ),
                      const SizedBox(height: 16),
                    ],

                    const SizedBox(height: 4),

                    // Submit Button
                    SizedBox(
                      height: 52,
                      child: Container(
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [Color(0xFF0D1B2A), Color(0xFF1E3A8A)],
                            begin: Alignment.centerLeft,
                            end: Alignment.centerRight,
                          ),
                          borderRadius: BorderRadius.circular(14),
                          boxShadow: const [
                            BoxShadow(
                              color: Color(0x241E3A8A),
                              blurRadius: 14,
                              offset: Offset(0, 6),
                            ),
                          ],
                        ),
                        child: ElevatedButton(
                          onPressed: _isLoading ? null : _handleSubmit,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.transparent,
                            disabledBackgroundColor: Colors.transparent,
                            shadowColor: Colors.transparent,
                            foregroundColor: Colors.white,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                          child: _isLoading
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Text(
                                      _buttonText,
                                      style: GoogleFonts.inter(
                                        fontSize: 15.5,
                                        fontWeight: FontWeight.w600,
                                        color: Colors.white,
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    const Icon(Icons.arrow_forward_rounded, size: 18),
                                  ],
                                ),
                        ),
                      ),
                    ),

                    // Guest Mode CTA (Login Mode)
                    if (widget.mode == AuthMode.login && widget.onContinueAsGuest != null) ...[
                      const SizedBox(height: 18),
                      Row(
                        children: [
                          const Expanded(child: Divider(color: Color(0xFFE2E8F0), height: 1)),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Text(
                              'OR',
                              style: GoogleFonts.inter(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: const Color(0xFF94A3B8),
                                letterSpacing: 0.6,
                              ),
                            ),
                          ),
                          const Expanded(child: Divider(color: Color(0xFFE2E8F0), height: 1)),
                        ],
                      ),
                      const SizedBox(height: 18),
                      SizedBox(
                        height: 50,
                        child: OutlinedButton.icon(
                          onPressed: _isLoading ? null : widget.onContinueAsGuest,
                          icon: const Icon(
                            Icons.explore_outlined,
                            size: 19,
                            color: Color(0xFF2563EB),
                          ),
                          label: Text(
                            'Continue in Guest Mode',
                            style: GoogleFonts.inter(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w600,
                              color: const Color(0xFF0D1B2A),
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            backgroundColor: const Color(0xFFF8FAFC),
                            side: const BorderSide(color: Color(0xFFCBD5E1), width: 1.2),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),

              if (widget.extraContent != null) ...[
                const SizedBox(height: 14),
                widget.extraContent!,
              ],

              // Footer
              const SizedBox(height: 24),
              DefaultTextStyle(
                style: GoogleFonts.inter(
                  fontSize: 12.5,
                  color: const Color(0xFF667085),
                ),
                textAlign: TextAlign.center,
                child: widget.footer ?? _buildDefaultFooter(),
              ),
            ],
          ),
    );
  }

  void _showTermsModal(BuildContext context) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        height: MediaQuery.of(ctx).size.height * 0.72,
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: const Color(0xFFCBD5E1),
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF5F3FF),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.description_outlined, color: Color(0xFF5B21B6), size: 20),
                    ),
                    const SizedBox(width: 10),
                    Text(
                      'Terms & Conditions',
                      style: GoogleFonts.inter(
                        fontSize: 16.5,
                        fontWeight: FontWeight.w800,
                        color: const Color(0xFF0D1B2A),
                      ),
                    ),
                  ],
                ),
                IconButton(
                  icon: const Icon(Icons.close_rounded, color: Color(0xFF8A8F98)),
                  onPressed: () => Navigator.of(ctx).pop(),
                ),
              ],
            ),
            const Divider(height: 24, color: Color(0xFFE2E8F0)),
            Expanded(
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                child: Text(
                  'Welcome to Hour Stay. By creating an account and using our services, you agree to comply with our booking policies, guest conduct guidelines, and reservation terms.\n\n'
                  '1. Account Registration: You must provide accurate and verifiable personal details (name, email, phone number) when creating an account.\n\n'
                  '2. Bookings & Cancellations: Reservations are subject to property availability and specific check-in/check-out policies. Cancellation penalties apply as per the booked rate plan.\n\n'
                  '3. Guest Identity: Valid government-issued photo ID is required during physical check-in at the property.\n\n'
                  '4. Payments & Invoicing: All applicable room charges, taxes, and service fees must be settled in accordance with the billing folio.\n\n'
                  '5. Responsible Use: Guests are expected to maintain proper conduct and respect property guidelines and safety measures during their stay.',
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    height: 1.6,
                    color: const Color(0xFF334155),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              height: 46,
              child: ElevatedButton(
                onPressed: () => Navigator.of(ctx).pop(),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF0D1B2A),
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text('I Understand', style: TextStyle(fontWeight: FontWeight.w700)),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showPrivacyModal(BuildContext context) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        height: MediaQuery.of(ctx).size.height * 0.72,
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: const Color(0xFFCBD5E1),
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEDE9FE),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.privacy_tip_outlined, color: Color(0xFF5B21B6), size: 20),
                    ),
                    const SizedBox(width: 10),
                    Text(
                      'Privacy Policy',
                      style: GoogleFonts.inter(
                        fontSize: 16.5,
                        fontWeight: FontWeight.w800,
                        color: const Color(0xFF0D1B2A),
                      ),
                    ),
                  ],
                ),
                IconButton(
                  icon: const Icon(Icons.close_rounded, color: Color(0xFF8A8F98)),
                  onPressed: () => Navigator.of(ctx).pop(),
                ),
              ],
            ),
            const Divider(height: 24, color: Color(0xFFE2E8F0)),
            Expanded(
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                child: Text(
                  'At Hour Stay, we prioritize your privacy and data security. This Privacy Policy outlines how your personal information is collected, protected, and used.\n\n'
                  '1. Information Collected: We collect your name, contact details (email and phone number), booking history, and device information to deliver seamless hospitality experiences.\n\n'
                  '2. How We Use Data: Your information is used exclusively for processing reservations, sending instant check-in notifications, issuing GST invoices, and account security.\n\n'
                  '3. Data Protection: All data is encrypted in transit and at rest using industry-standard protocols. We do not sell or rent your personal information to third parties.\n\n'
                  '4. Notifications: You may receive service alerts (e.g., booking confirmations, room readiness) via SMS, email, or push notifications.\n\n'
                  '5. Your Rights: You can request profile updates or account deletion anytime from the Profile settings section in the app.',
                  style: GoogleFonts.inter(
                    fontSize: 13,
                    height: 1.6,
                    color: const Color(0xFF334155),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              height: 46,
              child: ElevatedButton(
                onPressed: () => Navigator.of(ctx).pop(),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF0D1B2A),
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text('I Understand', style: TextStyle(fontWeight: FontWeight.w700)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

