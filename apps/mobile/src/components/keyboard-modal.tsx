import { KeyboardAvoidingView, Modal as RNModal, View, type ModalProps } from "react-native";
import { useBottomInset } from "@/lib/insets";
import { colors } from "@/lib/theme";

/**
 * A Modal whose content moves up for the on-screen keyboard and stays clear of the Android
 * navigation bar. Android apps are edge-to-edge: the window no longer resizes when the keyboard
 * opens, and modals draw underneath the navigation bar. Without this, the keyboard or the
 * three-button navigation bar covers the inputs and buttons at the bottom of a sheet.
 * Bottom sheets (animationType "slide") get a strip in the sheet colour behind the navigation
 * bar so the sheet looks continuous.
 */
export function Modal({ children, sheetColor = colors.cardSolid, ...props }: ModalProps & { sheetColor?: string }) {
  const bottom = useBottomInset();
  const sheet = props.animationType === "slide";
  return (
    <RNModal {...props} navigationBarTranslucent statusBarTranslucent={props.statusBarTranslucent ?? true}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingBottom: bottom }}>{children}</View>
        {sheet && bottom > 0 ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: bottom, backgroundColor: sheetColor }} /> : null}
      </KeyboardAvoidingView>
    </RNModal>
  );
}
