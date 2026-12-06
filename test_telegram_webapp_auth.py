"""Regression tests for Telegram Mini App initData verification."""
import hashlib
import hmac
import json
import time
import unittest
from urllib.parse import parse_qs, urlencode
from unittest.mock import patch

import app


BOT_TOKEN = "123456:TEST_TOKEN_FOR_UNIT_TESTS"


def make_init_data(user_id=42, auth_date=None, token=BOT_TOKEN):
    fields = {
        "auth_date": str(int(time.time()) if auth_date is None else int(auth_date)),
        "query_id": "AAEAAAE",
        "user": json.dumps({"id": user_id, "first_name": "Test"}, separators=(",", ":")),
    }
    check_string = "\n".join(f"{key}={value}" for key, value in sorted(fields.items()))
    secret = hmac.new(token.encode(), b"WebAppData", hashlib.sha256).digest()
    fields["hash"] = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()
    return urlencode(fields)


class TelegramWebAppAuthTests(unittest.TestCase):
    def test_accepts_valid_telegram_signature(self):
        with patch.object(app, "BOT_TOKEN", BOT_TOKEN):
            self.assertEqual(app.verified_webapp_user_id(make_init_data()), "42")

    def test_rejects_modified_user_payload(self):
        fields = parse_qs(make_init_data())
        fields["user"] = [json.dumps({"id": 43, "first_name": "Test"}, separators=(",", ":"))]
        data = urlencode({key: values[0] for key, values in fields.items()})
        with patch.object(app, "BOT_TOKEN", BOT_TOKEN):
            self.assertIsNone(app.verified_webapp_user_id(data))

    def test_rejects_missing_signature(self):
        with patch.object(app, "BOT_TOKEN", BOT_TOKEN):
            self.assertIsNone(app.verified_webapp_user_id("auth_date=123"))

    def test_rejects_expired_signature(self):
        data = make_init_data(auth_date=time.time() - 86401)
        with patch.object(app, "BOT_TOKEN", BOT_TOKEN):
            self.assertIsNone(app.verified_webapp_user_id(data))

    def test_rejects_future_signature(self):
        data = make_init_data(auth_date=time.time() + 120)
        with patch.object(app, "BOT_TOKEN", BOT_TOKEN):
            self.assertIsNone(app.verified_webapp_user_id(data))

    def test_rejects_when_bot_token_is_missing(self):
        with patch.object(app, "BOT_TOKEN", ""):
            self.assertIsNone(app.verified_webapp_user_id(make_init_data()))


if __name__ == "__main__":
    unittest.main()
