<?php
// ============================================================
// MODULE 9: Notifications
// Requires PHPMailer installed via Composer:
//   composer require phpmailer/phpmailer
// If you haven't set up Composer, this file will just log
// notifications to a text file instead of actually emailing -
// good enough for a demo.
// ============================================================

function send_notification($to_email, $subject, $message) {
    $composer_autoload = __DIR__ . '/../../vendor/autoload.php';

    if (file_exists($composer_autoload)) {
        require_once $composer_autoload;

        $mail = new PHPMailer\PHPMailer\PHPMailer(true);
        try {
            // ---- Configure with your SMTP details ----
            $mail->isSMTP();
            $mail->Host = 'smtp.gmail.com';
            $mail->SMTPAuth = true;
            $mail->Username = 'youremail@gmail.com';       // change this
            $mail->Password = 'your-app-password';          // change this (use an App Password)
            $mail->SMTPSecure = 'tls';
            $mail->Port = 587;

            $mail->setFrom('noreply@civiccrs.com', 'Civic CRS');
            $mail->addAddress($to_email);
            $mail->Subject = $subject;
            $mail->Body = $message;

            $mail->send();
            return true;
        } catch (Exception $e) {
            error_log('Notification failed: ' . $mail->ErrorInfo);
            return false;
        }
    } else {
        // Fallback for demo purposes: log instead of sending real email
        $log = date('Y-m-d H:i:s') . " | TO: $to_email | SUBJECT: $subject | MSG: $message\n";
        file_put_contents(__DIR__ . '/../../notifications_log.txt', $log, FILE_APPEND);
        return true;
    }
}
