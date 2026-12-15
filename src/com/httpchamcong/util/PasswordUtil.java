package com.httpchamcong.util;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Băm / kiểm tra mật khẩu bằng PBKDF2-HMAC-SHA256 (thư viện chuẩn JDK).
 *
 * Định dạng lưu trong MySQL:
 *   pbkdf2_sha256$<iterations>$<salt-base64>$<hash-base64>
 *
 * - Không bao giờ lưu plaintext cho tài khoản mới.
 * - Vẫn đọc được dữ liệu cũ dạng plaintext để tự nâng cấp (legacy) khi đăng nhập,
 *   sau đó UserDAO ghi lại hash vào MySQL.
 */
public final class PasswordUtil {

    private static final String PREFIX = "pbkdf2_sha256";
    private static final int ITERATIONS = 120_000;
    private static final int SALT_BYTES = 16;
    private static final int HASH_BITS = 256;
    private static final SecureRandom RANDOM = new SecureRandom();

    private PasswordUtil() {}

    /** Trả về chuỗi hash an toàn để lưu DB. */
    public static String hash(String rawPassword) {
        if (rawPassword == null) throw new IllegalArgumentException("password null");
        byte[] salt = new byte[SALT_BYTES];
        RANDOM.nextBytes(salt);
        byte[] hash = pbkdf2(rawPassword.toCharArray(), salt, ITERATIONS);
        return PREFIX + "$" + ITERATIONS + "$"
            + Base64.getEncoder().encodeToString(salt) + "$"
            + Base64.getEncoder().encodeToString(hash);
    }

    /**
     * Kiểm tra mật khẩu người dùng nhập với giá trị lưu trong DB.
     * Hỗ trợ cả hash PBKDF2 mới và plaintext legacy (để nâng cấp dần).
     */
    public static boolean verify(String rawPassword, String storedValue) {
        if (rawPassword == null || storedValue == null || storedValue.isEmpty()) return false;

        if (!isHashed(storedValue)) {
            // Legacy: dữ liệu cũ đang lưu plaintext.
            return MessageDigest.isEqual(
                rawPassword.getBytes(StandardCharsets.UTF_8),
                storedValue.getBytes(StandardCharsets.UTF_8));
        }

        String[] parts = storedValue.split("\\$", -1);
        if (parts.length != 4 || !PREFIX.equals(parts[0])) return false;
        try {
            int iterations = Integer.parseInt(parts[1]);
            if (iterations <= 0 || iterations > 2_000_000) return false;
            byte[] salt = Base64.getDecoder().decode(parts[2]);
            byte[] expected = Base64.getDecoder().decode(parts[3]);
            byte[] actual = pbkdf2(rawPassword.toCharArray(), salt, iterations);
            return MessageDigest.isEqual(expected, actual);
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean isHashed(String value) {
        return value != null && value.startsWith(PREFIX + "$");
    }

    /** Nếu DB còn plaintext hoặc dùng tham số cũ, cần ghi lại hash mới. */
    public static boolean needsRehash(String storedValue) {
        if (!isHashed(storedValue)) return true;
        String[] parts = storedValue.split("\\$", -1);
        if (parts.length != 4) return true;
        try {
            return Integer.parseInt(parts[1]) < ITERATIONS;
        } catch (NumberFormatException e) {
            return true;
        }
    }

    private static byte[] pbkdf2(char[] password, byte[] salt, int iterations) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password, salt, iterations, HASH_BITS);
            SecretKeyFactory factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            return factory.generateSecret(spec).getEncoded();
        } catch (Exception e) {
            throw new IllegalStateException("Khong the bam mat khau", e);
        }
    }
}
