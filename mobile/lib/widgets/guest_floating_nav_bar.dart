import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class GuestBottomNav extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;
  final int activeBookingsCount;

  const GuestBottomNav({
    super.key,
    required this.currentIndex,
    required this.onTap,
    this.activeBookingsCount = 0,
  });

  static const List<GuestNavItem> items = [
    GuestNavItem(
      label: 'Bookings',
      icon: Icons.calendar_month_outlined,
      activeIcon: Icons.calendar_month_rounded,
    ),
    GuestNavItem(
      label: 'Search',
      icon: Icons.search_rounded,
      activeIcon: Icons.search_rounded,
    ),
    GuestNavItem(
      label: 'Home',
      icon: Icons.home_outlined,
      activeIcon: Icons.home_rounded,
    ),
    GuestNavItem(
      label: 'Payments',
      icon: Icons.account_balance_wallet_outlined,
      activeIcon: Icons.account_balance_wallet_rounded,
    ),
    GuestNavItem(
      label: 'Profile',
      icon: Icons.person_outline_rounded,
      activeIcon: Icons.person_rounded,
    ),
  ];

  static const double barHeight = 62.0;

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Container(
      height: barHeight + bottomInset,
      padding: EdgeInsets.only(bottom: bottomInset > 0 ? bottomInset : 4),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(
          top: BorderSide(color: Color(0xFFE2E8F0), width: 1),
        ),
      ),
      child: Row(
        children: List.generate(
          items.length,
          (index) => Expanded(
            child: _buildNavItem(index, items[index]),
          ),
        ),
      ),
    );
  }

  Widget _buildNavItem(int index, GuestNavItem item) {
    final bool selected = currentIndex == index;
    const Color activeColor = Color(0xFF2563EB);
    const Color inactiveColor = Color(0xFF64748B);

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () {
        HapticFeedback.selectionClick();
        onTap(index);
      },
      child: SizedBox(
        height: barHeight,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              selected ? item.activeIcon : item.icon,
              size: 22,
              color: selected ? activeColor : inactiveColor,
            ),
            const SizedBox(height: 4),
            Text(
              item.label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: selected ? activeColor : inactiveColor,
                fontSize: 10.5,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                letterSpacing: -0.1,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class GuestNavItem {
  final String label;
  final IconData icon;
  final IconData activeIcon;

  const GuestNavItem({
    required this.label,
    required this.icon,
    required this.activeIcon,
  });
}

/// Type alias for backward compatibility or alternate naming
typedef GuestFloatingNavBar = GuestBottomNav;
