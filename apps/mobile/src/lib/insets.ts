import { useEffect, useState } from "react";
import { Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Space to leave at the bottom of the screen for the Android navigation bar.
 * Android 15+ apps are edge-to-edge: the app draws underneath the navigation bar, which is
 * about 48 dp tall with the three-button bar and ~16–24 dp with gesture navigation. Without
 * this space the lowest buttons and list rows sit hidden behind it.
 * While the keyboard is open the keyboard already covers that area (and the screens are padded
 * for the keyboard), so the inset drops to 0 to avoid a double gap.
 */
export function useBottomInset(): number {
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return keyboard ? 0 : insets.bottom;
}
