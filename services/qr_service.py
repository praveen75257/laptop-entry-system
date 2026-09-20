import io
import json
import base64
import qrcode
from utils.helpers import generate_qr_signature

class QRService:
    @staticmethod
    def build_payload(student_data):
        """Build canonical dictionary for student QR with signature."""
        payload = {
            "qr_version": 1,
            "student_name": student_data.get('student_name') or student_data.get('name', ''),
            "registration_number": str(student_data.get('registration_number', '')).strip().upper(),
            "department": student_data.get('department', ''),
            "year": student_data.get('year', ''),
            "phone_number": str(student_data.get('phone_number', '')).strip(),
            "laptop_name": student_data.get('laptop_name', ''),
            "laptop_model_number": student_data.get('laptop_model_number', '')
        }
        payload["signature"] = generate_qr_signature(payload)
        return payload

    @staticmethod
    def generate_qr_base64(student_data):
        """Generate base64 Data URL directly in memory for HTML preview."""
        payload = QRService.build_payload(student_data)
        json_str = json.dumps(payload, separators=(',', ':'))

        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=8,
            border=3
        )
        qr.add_data(json_str)
        qr.make(fit=True)

        img = qr.make_image(fill_color='black', back_color='white')
        buf = io.BytesIO()
        img.save(buf, format='PNG')
        buf.seek(0)
        encoded = base64.b64encode(buf.getvalue()).decode('utf-8')
        return f"data:image/png;base64,{encoded}"

    @staticmethod
    def generate_qr_bytes(student_data):
        """Generate raw PNG bytes in memory for streaming download."""
        payload = QRService.build_payload(student_data)
        json_str = json.dumps(payload, separators=(',', ':'))

        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=10,
            border=4
        )
        qr.add_data(json_str)
        qr.make(fit=True)

        img = qr.make_image(fill_color='black', back_color='white')
        buf = io.BytesIO()
        img.save(buf, format='PNG')
        buf.seek(0)
        return buf.getvalue()

    @staticmethod
    def _get_font(size, bold=False):
        """Helper to get best available font with graceful fallbacks."""
        from PIL import ImageFont
        font_names = (
            ["arialbd.ttf", "segoeuib.ttf", "DejaVuSans-Bold.ttf"]
            if bold
            else ["arial.ttf", "segoeui.ttf", "DejaVuSans.ttf"]
        )
        for name in font_names:
            try:
                return ImageFont.truetype(name, size)
            except Exception:
                continue
        try:
            return ImageFont.load_default(size=size)
        except Exception:
            return ImageFont.load_default()

    @staticmethod
    def generate_card_png(student_data):
        """Generate a complete, high-resolution QR card PNG image matching the printable pass."""
        from PIL import Image, ImageDraw
        from utils.helpers import format_qr_date

        width = 800
        height = 1060

        card = Image.new('RGB', (width, height), '#ffffff')
        draw = ImageDraw.Draw(card)

        # 1. Outer Card Border
        draw.rounded_rectangle([15, 15, width - 15, height - 15], radius=16, outline="#1e293b", width=3)

        # 2. Header Banner
        header_h = 100
        draw.rounded_rectangle([15, 15, width - 15, header_h], radius=16, fill="#0f172a")
        # Square off bottom of header
        draw.rectangle([15, header_h - 16, width - 15, header_h], fill="#0f172a")
        draw.line([15, header_h, width - 15, header_h], fill="#3b82f6", width=2)

        # Header Titles
        title_font = QRService._get_font(26, bold=True)
        sub_font = QRService._get_font(13, bold=False)

        title_text = "COLLEGE LAPTOP ACCESS QR"
        sub_text = "CPAT Gate • Campus Security & Entry Management System"

        # Center title
        t_bbox = draw.textbbox((0, 0), title_text, font=title_font)
        t_w = t_bbox[2] - t_bbox[0]
        draw.text(((width - t_w) // 2, 28), title_text, fill="#ffffff", font=title_font)

        s_bbox = draw.textbbox((0, 0), sub_text, font=sub_font)
        s_w = s_bbox[2] - s_bbox[0]
        draw.text(((width - s_w) // 2, 65), sub_text, fill="#94a3b8", font=sub_font)

        # 3. QR Code Section
        payload = QRService.build_payload(student_data)
        json_str = json.dumps(payload, separators=(',', ':'))

        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=7,
            border=2
        )
        qr.add_data(json_str)
        qr.make(fit=True)
        qr_img = qr.make_image(fill_color='black', back_color='white').convert('RGB')

        qr_size = 230
        qr_img_resized = qr_img.resize((qr_size, qr_size), Image.Resampling.LANCZOS)
        qr_x = (width - qr_size) // 2
        qr_y = 125

        # QR Frame / border
        draw.rounded_rectangle([qr_x - 12, qr_y - 12, qr_x + qr_size + 12, qr_y + qr_size + 12], radius=12, fill="#ffffff", outline="#cbd5e1", width=2)
        card.paste(qr_img_resized, (qr_x, qr_y))

        # 4. Validity Duration Strip
        val_top = qr_y + qr_size + 24
        val_h = 56
        draw.rounded_rectangle([40, val_top, width - 40, val_top + val_h], radius=8, fill="#f8fafc", outline="#3b82f6", width=2)

        start_date_fmt = format_qr_date(student_data.get('start_date') or student_data.get('Start_Date'))
        end_date_fmt = format_qr_date(student_data.get('end_date') or student_data.get('End_Date'))

        val_label_font = QRService._get_font(12, bold=False)
        val_value_font = QRService._get_font(15, bold=True)

        col1_x = 70
        col2_x = 450
        v_text_y = val_top + 10

        draw.text((col1_x, v_text_y), "START DATE", fill="#64748b", font=val_label_font)
        draw.text((col1_x, v_text_y + 16), start_date_fmt, fill="#0f172a", font=val_value_font)

        draw.text((col2_x, v_text_y), "END DATE", fill="#64748b", font=val_label_font)
        draw.text((col2_x, v_text_y + 16), end_date_fmt, fill="#0f172a", font=val_value_font)

        # 5. Student Details Container
        grid_top = val_top + val_h + 18
        grid_h = 430
        draw.rounded_rectangle([40, grid_top, width - 40, grid_top + grid_h], radius=12, fill="#f8fafc", outline="#e2e8f0", width=1)

        label_font = QRService._get_font(11, bold=False)
        val_font = QRService._get_font(15, bold=True)
        code_font = QRService._get_font(15, bold=True)

        fields = [
            ("STUDENT NAME", student_data.get('student_name') or student_data.get('Student_Name', '—'),
             "REGISTRATION NUMBER", student_data.get('registration_number') or student_data.get('Registration_Number', '—')),
            ("DEPARTMENT", student_data.get('department') or student_data.get('Department', '—'),
             "YEAR OF STUDY", student_data.get('year') or student_data.get('Year', '—')),
            ("PHONE NUMBER", student_data.get('phone_number') or student_data.get('Phone_Number', '—'),
             "LAPTOP BRAND", student_data.get('laptop_name') or student_data.get('Laptop_Name', '—')),
            ("LAPTOP MODEL NUMBER", student_data.get('laptop_model_number') or student_data.get('Laptop_Model_Number', '—'),
             "SECURITY STATUS", "ACTIVE / VERIFIED")
        ]

        curr_y = grid_top + 20
        row_gap = 70

        for left_lbl, left_val, right_lbl, right_val in fields:
            # Left column
            draw.text((65, curr_y), left_lbl, fill="#64748b", font=label_font)
            draw.text((65, curr_y + 16), str(left_val)[:28], fill="#0f172a", font=val_font)

            # Right column
            draw.text((430, curr_y), right_lbl, fill="#64748b", font=label_font)
            val_color = "#16a34a" if right_lbl == "SECURITY STATUS" else "#0f172a"
            fnt = code_font if "NUMBER" in right_lbl else val_font
            draw.text((430, curr_y + 16), str(right_val)[:28], fill=val_color, font=fnt)

            # Subtle row divider
            draw.line([65, curr_y + row_gap - 12, width - 65, curr_y + row_gap - 12], fill="#edf2f7", width=1)
            curr_y += row_gap

        # Extra Validity row inside the details card for complete symmetry
        draw.text((65, curr_y), "PASS VALIDITY DURATION", fill="#64748b", font=label_font)
        draw.text((65, curr_y + 16), f"{start_date_fmt}   TO   {end_date_fmt}", fill="#2563eb", font=val_font)

        draw.text((430, curr_y), "ISSUING AUTHORITY", fill="#64748b", font=label_font)
        draw.text((430, curr_y + 16), "CPAT CAMPUS SECURITY", fill="#0f172a", font=val_font)

        # 6. Footer Note
        ft_y = height - 52
        ft_text = "Official CPAT Gate Access Card • Must be presented at college gate security"
        ft_font = QRService._get_font(11, bold=False)
        ft_bbox = draw.textbbox((0, 0), ft_text, font=ft_font)
        ft_w = ft_bbox[2] - ft_bbox[0]
        draw.text(((width - ft_w) // 2, ft_y), ft_text, fill="#64748b", font=ft_font)

        # Save to buffer
        buf = io.BytesIO()
        card.save(buf, format='PNG', quality=95)
        buf.seek(0)
        return buf.getvalue()

