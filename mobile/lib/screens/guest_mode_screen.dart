import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../colours.dart';
import '../providers/auth_provider.dart';
import '../providers/manager/room_provider.dart';
import '../widgets/guest_floating_nav_bar.dart';
import 'auth/login_screen.dart';
import 'guest/bookings/guest_bookings_screen.dart';
import 'guest/guest_layout.dart';
import 'guest/home/guest_home_screen.dart';
import 'guest/payments/guest_payments_screen.dart';
import 'guest/profile/guest_profile_screen.dart';
import 'guest/search/guest_search_screen.dart';

class GuestModeScreen extends StatefulWidget {
  const GuestModeScreen({super.key});

  @override
  State<GuestModeScreen> createState() => _GuestModeScreenState();
}

class _GuestModeScreenState extends State<GuestModeScreen> {
  int _currentIndex = 2; // Default to Home screen (index 2)

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<RoomProvider>().fetchAll(silent: true);
    });
  }

  void _navigateToLogin() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthProvider>().user;
    if (user != null && user.isGuestRole) {
      return const GuestLayout();
    }

    final screens = [
      GuestBookingsScreen(
        onNavigateTab: (index) => setState(() => _currentIndex = index),
      ), // Index 0: Bookings
      GuestSearchScreen(
        onNavigateTab: (index) => setState(() => _currentIndex = index),
      ), // Index 1: Search & Explore
      GuestHomeScreen(
        isGuestMode: true,
        onNavigateTab: (index) => setState(() => _currentIndex = index),
      ), // Index 2: Home
      GuestPaymentsScreen(
        onNavigateTab: (index) => setState(() => _currentIndex = index),
      ), // Index 3: Payments
      GuestProfileScreen(
        onNavigateTab: (index) => setState(() => _currentIndex = index),
      ), // Index 4: Profile
    ];

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: _currentIndex == 2
          ? AppBar(
              backgroundColor: Colors.white,
              surfaceTintColor: Colors.transparent,
              elevation: 0,
              scrolledUnderElevation: 0,
              automaticallyImplyLeading: false,
              titleSpacing: 16,
              bottom: const PreferredSize(
                preferredSize: Size.fromHeight(1),
                child: Divider(height: 1, thickness: 1, color: Color(0xFFE2E8F0)),
              ),
              title: Row(
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                    ),
                    padding: const EdgeInsets.all(6),
                    child: Image.asset(
                      'assets/logo.png',
                      fit: BoxFit.contain,
                      errorBuilder: (_, _, _) => const Icon(
                        Icons.hotel_rounded,
                        size: 20,
                        color: navy,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        RichText(
                          text: const TextSpan(
                            children: [
                              TextSpan(
                                text: 'Hour ',
                                style: TextStyle(
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.w800,
                                  color: Color(0xFF0D1B2A),
                                  letterSpacing: -0.3,
                                ),
                              ),
                              TextSpan(
                                text: 'Stay',
                                style: TextStyle(
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.w800,
                                  color: Color(0xFF2563EB),
                                  letterSpacing: -0.3,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 1),
                        const Text(
                          'Guest Mode',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: Color(0xFF64748B),
                            letterSpacing: -0.1,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              actions: [
                Padding(
                  padding: const EdgeInsets.only(right: 14),
                  child: TextButton.icon(
                    onPressed: _navigateToLogin,
                    icon: const Icon(Icons.login_rounded, size: 15, color: Color(0xFF2563EB)),
                    label: Text(
                      'Sign In',
                      style: GoogleFonts.inter(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: const Color(0xFF2563EB),
                      ),
                    ),
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      backgroundColor: const Color(0xFFEFF6FF),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                        side: const BorderSide(color: Color(0xFFBFDBFE), width: 1.0),
                      ),
                    ),
                  ),
                ),
              ],
            )
          : null,
      body: Stack(
        children: [
          Positioned.fill(
            child: IndexedStack(
              index: _currentIndex,
              children: screens,
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: GuestBottomNav(
              currentIndex: _currentIndex,
              activeBookingsCount: 0,
              onTap: (index) {
                setState(() => _currentIndex = index);
                if (index == 1 || index == 2) {
                  context.read<RoomProvider>().fetchAll(silent: true);
                }
              },
            ),
          ),
        ],
      ),
    );
  }
}
