import { KeyboardAvoidingView, Modal as RNModal, type ModalProps } from "react-native";

/**
 * A Modal whose content moves up for the on-screen keyboard. Android apps are edge-to-edge,
 * so the window no longer resizes when the keyboard opens: without this, the keyboard covers
 * the inputs and buttons at the bottom of a sheet.
 */
export function Modal({ children, ...props }: ModalProps) {
  return (
    <RNModal {...props}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {children}
      </KeyboardAvoidingView>
    </RNModal>
  );
}
