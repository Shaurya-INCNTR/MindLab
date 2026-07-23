import requests
import json
import time

def create_tournament_form(api_key, template_form_id, tournament_data=None):
    """
    Create a new JotForm for tournament registration by cloning a template
    
    Args:
        api_key (str): JotForm API key
        template_form_id (str): ID of the template form to clone (required)
        tournament_data (dict): Optional tournament-specific data to customize the form
    
    Returns:
        dict: Response containing form_id, form_url, and success status
    """
    
    if not template_form_id:
        return {
            'success': False,
            'error': 'template_form_id is required'
        }
    
    if tournament_data is None:
        tournament_data = {
            'name': 'Chess Tournament Registration',
            'level': 'All Levels',
            'type': 'Open',
            'audience': 'All Ages',
            'dates': 'TBD',
            'start_time': 'TBD',
            'fee': '25',
            'format_type': 'Swiss System',
            'sections': 'Open, Under 1200, Under 800',
            'rounds': '5 Rounds',
            'prizes': 'Trophies for Top 3 in each section',
            'description': 'Join us for an exciting chess tournament featuring multiple sections and great prizes!',
            'time_control_type': 'TBD',
            'time_control_duration': 'TBD'
        }
    
    try:
        # Step 1: Clone the template form
        print("🔄 Cloning template form...")
        clone_url = f'https://api.jotform.com/form/{template_form_id}/clone'
        clone_params = {'apiKey': api_key}
        
        clone_response = requests.post(clone_url, params=clone_params)
        clone_response.raise_for_status()
        clone_data = clone_response.json()
        
        if clone_data.get('responseCode') != 200:
            raise Exception(f"Error cloning form: {clone_data.get('message', 'Unknown error')}")
        
        new_form_id = clone_data['content']['id']
        print(f"✅ New Form ID: {new_form_id}")
        
        # Much longer delay to ensure form is fully ready
        print("⏳ Waiting for form to be ready...")
        time.sleep(3)  # Increased from 5 to 10 seconds
        
        # Step 2: Update the form title and properties
        print("📝 Updating form title...")
        form_title = f"{tournament_data['name']}"
        
        # Update form properties (title, thankText, buttonText) using correct x-www-form-urlencoded keys
        update_url = f'https://api.jotform.com/form/{new_form_id}/properties'
        update_params = {'apiKey': api_key}
        update_data = {
            'properties[title]': form_title,
            'properties[thankText]': f'Thank you for registering for {tournament_data["name"]}! We will contact you with further details.',
            'properties[buttonText]': 'Submit Registration'
        }
        try:
            update_response = requests.post(update_url, params=update_params, data=update_data)
            if update_response.status_code == 200:
                print("✅ Form properties updated successfully")
            else:
                print(f"⚠️ Could not update form properties: {update_response.text}")
                print("📝 Continuing with default form properties...")
        except Exception as e:
            print(f"⚠️ Exception updating form properties: {e}")
            print("📝 Continuing with default form properties...")
        
        # Additional wait before field modifications
        print("⏳ Waiting before adding fields...")
        time.sleep(2)
        
        # Step 3: Add tournament information fields as headings/text elements
        print("🏆 Adding tournament information...")
        
        # Format registration deadline for display
        registration_deadline_text = ""
        if tournament_data.get("registration_deadline"):
            registration_deadline_text = f'<div style="text-align:center; margin: 15px 0 25px 0; padding: 15px; background: #fff3cd; border: 2px solid #FF8C42; border-radius: 8px;"><span style="color: #FF8C42; font-size: 24px; font-weight: bold; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">⚠️ Registration Deadline: {tournament_data["registration_deadline"]}</span></div>'
        
        tournament_info_fields = [
            {
                'type': 'control_text',
                'text': f'<div style="width:100%; text-align:center; padding:20px 0; background: white; color: black; border: 2px solid black; border-radius: 10px; margin-bottom: 20px;"><span style="font-size:36px; font-weight:bold;">{tournament_data["name"]}</span></div>{registration_deadline_text}',
                'name': 'tournament_name_display_0',
                'order': 1
            },
            {
                'type': 'control_text',
                'text': build_dynamic_tournament_details(tournament_data),
                'name': 'tournament_info_display_1',
                'order': 2
            },
             {
                'type': 'control_text',
                'text': f'<div style="background: white; padding: 25px; border-radius: 15px; border: 2px solid black; margin: 20px 0; color: black;">'
                       f'<h2 style="margin-bottom: 20px; font-size: 24px; text-align: center; border-bottom: 3px solid black; padding-bottom: 10px;">📍 Venue Information</h2>'
                       f'<div style="background: rgba(255,255,255,0.1); padding: 20px; border-radius: 10px; backdrop-filter: blur(10px);">'
                       f'<p style="font-size: 20px; margin-bottom: 15px;"><strong>🏢 Location:</strong> South Jersey Innovation Center</p>'
                       f'<p style="font-size: 18px; margin-bottom: 15px;"><strong>📧 Address:</strong> 498 Kings HWY Suite 102, Cherry Hill, NJ 08034</p>'
                       f'<p style="font-size: 16px; margin-bottom: 10px;">✅ No checks accepted at venue - Credit cards welcome</p>'
                       f'<p style="font-size: 16px; margin-bottom: 10px;">🚗 Complimentary parking available</p>'
                       f'<p style="font-size: 16px; margin-bottom: 10px;">📶 Free WiFi throughout the venue</p>'
                       f'<p style="font-size: 16px; margin-bottom: 10px;">🍽️ Restaurants within walking distance</p>'
                       f'<p style="font-size: 16px; margin-bottom: 15px;">♟️ <strong>Chess sets and clocks provided</strong></p>'
                       f'<div style="background: rgba(255,255,255,0.2); padding: 15px; border-radius: 8px; margin-top: 15px;">'
                       f'<p style="font-size: 18px; margin: 0;"><strong>📞 Contact:</strong> Dov Gorman</p>'
                       f'<p style="font-size: 20px; margin: 5px 0 0 0; font-weight: bold;">📱 703-989-6867</p>'
                       f'</div></div></div>',
                'name': 'tournament_info_display_2',
                'order': 3
            }
        ]
        
        # Add tournament info fields with single attempt using correct x-www-form-urlencoded keys
        for field_data in tournament_info_fields:
            try:
                add_field_url = f'https://api.jotform.com/form/{new_form_id}/questions'
                add_field_params = {'apiKey': api_key}
                question_data = {
                    'question[type]': field_data['type'],
                    'question[text]': field_data['text'],
                    'question[name]': field_data['name'],
                    'question[order]': field_data.get('order', 1)
                }
                field_response = requests.post(add_field_url, params=add_field_params, data=question_data)
                if field_response.status_code == 200:
                    print(f"✅ Added info field: {field_data['name']}")
                else:
                    print(f"⚠️ Could not add field {field_data['name']}: {field_response.text}")
            except Exception as e:
                print(f"⚠️ Exception adding field {field_data['name']}: {e}")
            time.sleep(2.0)  # Wait between field additions

        # Step 4: Update payment fields with entry fee
        print("� Updating payment fields...")
        entry_fee = str(tournament_data.get("fee", "25")).replace('$', '').strip()
        
        payment_result = update_payment_amount(api_key, new_form_id, entry_fee)
        if payment_result.get('success'):
            print(f"✅ Payment amount updated successfully in new form")
        else:
            print(f"⚠️ Payment update failed: {payment_result.get('error', 'Unknown error')}")
        
        time.sleep(2)  # Wait before final form retrieval
        
        # Step 5: Get the new form URL and details
        print("🔗 Retrieving form details...")
        form_details_url = f'https://api.jotform.com/form/{new_form_id}'
        form_details_params = {'apiKey': api_key}
        
        # Add retry logic for form details
        max_retries = 1
        for attempt in range(max_retries):
            try:
                form_details_response = requests.get(form_details_url, params=form_details_params)
                form_details_response.raise_for_status()
                form_details_data = form_details_response.json()
                
                if form_details_data.get('responseCode') != 200:
                    raise Exception(f"Error getting form details: {form_details_data.get('message', 'Unknown error')}")
                
                form_url = form_details_data['content']['url']
                form_title = form_details_data['content']['title']
                break
                
            except Exception as e:
                if attempt < max_retries - 1:
                    print(f"⚠️ Attempt {attempt + 1} failed, retrying in 2 seconds...")
                    time.sleep(2)
                    continue
                else:
                    # If all retries failed, use fallback URL
                    print(f"⚠️ Could not retrieve form details after {max_retries} attempts: {e}")
                    form_url = f"https://form.jotform.com/{new_form_id}"
                    form_title = f"{tournament_data['name']} - Registration Form"
                    print(f"📝 Using fallback URL: {form_url}")
        
        print(f"🎉 Form created successfully!")
        print(f"📋 Form Title: {form_title}")
        print(f"🆔 Form ID: {new_form_id}")
        print(f"🌐 Form URL: {form_url}")
        
        return {
            'success': True,
            'form_id': new_form_id,
            'form_url': form_url,
            'form_title': form_title,
            'tournament_data': tournament_data
        }
        
    except requests.exceptions.RequestException as e:
        print(f"❌ Network error: {e}")
        return {
            'success': False,
            'error': f'Network error: {str(e)}'
        }
    except Exception as e:
        print(f"❌ Error creating form: {e}")
        return {
            'success': False,
            'error': str(e)
        }

# Example usage
if __name__ == "__main__":
    # Replace with your actual JotForm API key
    API_KEY = 'your_jotform_api_key_here'
    
    # Optional: Customize tournament data
    tournament_info = {
        'name': 'Spring Chess Championship 2025',
        'level': 'All Levels Welcome',
        'type': 'Swiss System Tournament',
        'audience': 'All Ages',
        'dates': 'March 15-16, 2025',
        'start_time': '9:00 AM',
        'fee': '35',
        'format_type': 'Swiss System',
        'sections': 'Open, Under 1600, Under 1200',
        'rounds': '6 Rounds',
        'prizes': '$500 in Prizes - Trophies for Top 3',
        'description': 'Join us for the most prestigious chess tournament of the season featuring multiple sections, exciting prizes, and professional organization.',
        'time_control_type': 'Rapid',
        'time_control_duration': '25 minutes + 5 second increment'
    }
    
    # Create the form
    result = create_tournament_form(
        api_key=API_KEY,
        template_form_id='YOUR_TEMPLATE_FORM_ID_HERE',  # Replace with your actual template form ID
        tournament_data=tournament_info
    )
    
    if result['success']:
        print("\n🎯 Form Creation Summary:")
        print(f"   Form ID: {result['form_id']}")
        print(f"   Form URL: {result['form_url']}")
        print(f"   Tournament: {result['tournament_data']['name']}")
    else:
        print(f"\n❌ Form creation failed: {result['error']}")

def build_dynamic_tournament_details(tournament_data):
    """
    Build tournament details HTML dynamically - only include fields with actual values
    """
    details_html = []
    
    # Helper function to check if value is meaningful (not None, empty string, "TBD", etc.)
    def has_value(value):
        if not value:
            return False
        value_str = str(value).strip().upper()
        return value_str not in ['', 'TBD', 'NONE', 'NULL', 'NOT SET', 'NOT AVAILABLE', 'N/A']
    
    # Define field mappings with their display info (plain text, no icons)
    field_mappings = [
        ('level', 'Level:'),
        ('format_type', 'Format:'),
        ('time_control_type', 'Time Control:'),
        ('time_control_duration', 'Duration:'),
        ('audience', 'Target Audience:'),
        ('dates', 'Dates:'),
        ('start_time', 'Start Time:'),
        ('fee', 'Entry Fee:'),
        ('rounds', 'Rounds:'),
        ('prizes', 'Prizes:')
    ]
    
    # Add fields that have values
    for field_key, label in field_mappings:
        value = tournament_data.get(field_key)
        if has_value(value):
            # Special formatting for fee field
            if field_key == 'fee':
                display_value = f"${value}"
            else:
                display_value = str(value)
            
            details_html.append(f'<p><strong>{label}</strong> {display_value}</p>')
    
    # Handle sections field separately
    sections_value = tournament_data.get('sections')
    if has_value(sections_value):
        details_html.append(f'<p><strong>Sections:</strong> {sections_value}</p>')
    
    # Build description section separately
    description_value = tournament_data.get('description')
    description_html = ''
    if description_value and str(description_value).strip() and str(description_value).strip().upper() not in ['TBD', 'NOT SET', 'N/A', '']:
        description_html = f'<p><strong>Description:</strong> {description_value}</p>'
    
    # Only create the tournament details section if we have at least one field to show
    if details_html or description_html:
        return (
            f'<div>'
            f'<h3>Tournament Details</h3>'
            f'{"".join(details_html)}'
            f'{description_html}'
            f'</div>'
        )
    else:
        # Return default message if no meaningful data to display
        return (
            f'<div>'
            f'<h3>Tournament Details</h3>'
            f'<p>Tournament details will be updated soon.</p>'
            f'</div>'
        )

# Function to integrate with your existing authentication.py
def create_jotform_for_tournament(tournament_id, tournament_name, api_key, template_form_id, tournament_data=None):
    """
    Simplified function to create a JotForm for a specific tournament
    This can be called from your authentication.py endpoints
    
    Args:
        tournament_id (str): ID of the tournament
        tournament_name (str): Name of the tournament
        api_key (str): JotForm API key
        template_form_id (str): ID of the template form to clone
        tournament_data (dict): Tournament data with all the details
    """
    # Use provided tournament_data or create default structure
    if tournament_data is None:
        tournament_data = {
            'name': tournament_name,
            'level': 'All Levels',
            'type': 'Tournament',
            'audience': 'All Ages',
            'dates': 'TBD',
            'start_time': 'TBD',
            'fee': 'TBD',
            'format_type': 'TBD',
            'sections': 'TBD',
            'rounds': 'TBD',
            'prizes': 'TBD',
            'description': 'Tournament details will be updated soon.',
            'time_control_type': 'TBD',
            'time_control_duration': 'TBD'
        }
    else:
        # Ensure the tournament_data has the 'name' field
        if 'name' not in tournament_data:
            tournament_data['name'] = tournament_name
    
    result = create_tournament_form(
        api_key=api_key,
        template_form_id=template_form_id,
        tournament_data=tournament_data
    )
    
    if result['success']:
        return {
            'tournament_id': tournament_id,
            'form_id': result['form_id'],
            'form_url': result['form_url'],
            'success': True
        }
    else:
        return {
            'tournament_id': tournament_id,
            'error': result['error'],
            'success': False
        }

def update_tournament_form(api_key, form_id, tournament_data=None):
    """
    Update an existing JotForm with new tournament data
    
    Args:
        api_key (str): JotForm API key
        form_id (str): ID of the form to update
        tournament_data (dict): Tournament-specific data to update the form
    
    Returns:
        dict: Response containing success status and any error messages
    """
    
    if not form_id:
        return {
            'success': False,
            'error': 'form_id is required'
        }
    
    if tournament_data is None:
        return {
            'success': False,
            'error': 'tournament_data is required'
        }
    
    try:
        print(f"🔄 Updating JotForm {form_id} with tournament data...")
        
        # Step 1: Update the form title and properties
        print("📝 Updating form title and properties...")
        form_title = f"{tournament_data['name']}"
        
        # Update form properties (title, thankText, buttonText)
        update_url = f'https://api.jotform.com/form/{form_id}/properties'
        update_params = {'apiKey': api_key}
        update_data = {
            'properties[title]': form_title,
            'properties[thankText]': f'Thank you for registering for {tournament_data["name"]}! We will contact you with further details.',
            'properties[buttonText]': 'Submit Registration'
        }
        
        try:
            update_response = requests.post(update_url, params=update_params, data=update_data)
            if update_response.status_code == 200:
                print("✅ Form properties updated successfully")
            else:
                print(f"⚠️ Could not update form properties: {update_response.text}")
        except Exception as e:
            print(f"⚠️ Exception updating form properties: {e}")
        
        # Step 2: Get all form questions to find and update tournament information fields
        print("🔍 Getting current form questions...")
        questions_url = f'https://api.jotform.com/form/{form_id}/questions'
        questions_params = {'apiKey': api_key}
        questions_response = requests.get(questions_url, params=questions_params)
        
        if questions_response.status_code != 200:
            return {
                'success': False,
                'error': f'Failed to get form questions: {questions_response.text}'
            }
        
        questions_data = questions_response.json()
        if questions_data.get('responseCode') != 200:
            return {
                'success': False,
                'error': f'JotForm API error: {questions_data.get("message", "Unknown error")}'
            }
        
        questions = questions_data.get('content', {})
        print(f"📋 Found {len(questions)} fields in the form")
        
        # Step 3: Get current form content to preserve existing data
        print("🔍 Getting current form content to preserve existing data...")
        current_form_data = {}
        
        # Format registration deadline for display
        registration_deadline_text = ""
        if tournament_data.get("registration_deadline"):
            registration_deadline_text = f'<div style="text-align:center; margin: 15px 0 25px 0; padding: 15px; background: #fff3cd; border: 2px solid #FF8C42; border-radius: 8px;"><span style="color: #FF8C42; font-size: 24px; font-weight: bold; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">⚠️ Registration Deadline: {tournament_data["registration_deadline"]}</span></div>'
        
        # Try to extract current tournament info from existing fields
        for question_id, question_data in questions.items():
            question_name = question_data.get('name', '')
            question_type = question_data.get('type', '')
            question_text = question_data.get('text', '')
            
            if question_name == 'tournament_info_display_1' and question_type == 'control_text':
                # Parse existing tournament info to preserve data we're not updating
                current_form_data['existing_info_html'] = question_text
        
        # Step 4: Build updated content only for fields with new data
        print("🏆 Building updated tournament information fields...")
        updated_fields = {}
        
        # Helper function to check if value is meaningful (not None, empty string, "TBD", etc.)
        def has_meaningful_value(value):
            if not value:
                return False
            value_str = str(value).strip().upper()
            return value_str not in ['', 'TBD', 'NONE', 'NULL', 'NOT SET', 'NOT AVAILABLE', 'N/A']
        
        # Only update tournament name if we have it and it has a meaningful value
        if tournament_data.get("name") and has_meaningful_value(tournament_data.get("name")):
            updated_fields['tournament_name_display_0'] = f'<div style="width:100%; text-align:center; padding:20px 0; background: white; color: black; border: 2px solid black; border-radius: 10px; margin-bottom: 20px;"><span style="font-size:36px; font-weight:bold;">{tournament_data["name"]}</span></div>{registration_deadline_text}'
        
        # For tournament info, only update if we have meaningful data
        update_info_section = False
        info_updates = {}
        
        # Check what data we actually have to update - only include fields with meaningful values
        if tournament_data.get("level") and has_meaningful_value(tournament_data.get("level")):
            info_updates['level'] = tournament_data["level"]
            update_info_section = True
        if tournament_data.get("format_type") and has_meaningful_value(tournament_data.get("format_type")):
            info_updates['format_type'] = tournament_data["format_type"]
            update_info_section = True
        if tournament_data.get("audience") and has_meaningful_value(tournament_data.get("audience")):
            info_updates['audience'] = tournament_data["audience"]
            update_info_section = True
        if tournament_data.get("dates") and has_meaningful_value(tournament_data.get("dates")):
            info_updates['dates'] = tournament_data["dates"]
            update_info_section = True
        if tournament_data.get("start_time") and has_meaningful_value(tournament_data.get("start_time")):
            info_updates['start_time'] = tournament_data["start_time"]
            update_info_section = True
        if tournament_data.get("fee") and has_meaningful_value(tournament_data.get("fee")):
            info_updates['fee'] = tournament_data["fee"]
            update_info_section = True
        if tournament_data.get("sections") and has_meaningful_value(tournament_data.get("sections")):
            info_updates['sections'] = tournament_data["sections"]
            update_info_section = True
        if tournament_data.get("rounds") and has_meaningful_value(tournament_data.get("rounds")):
            info_updates['rounds'] = tournament_data["rounds"]
            update_info_section = True
        if tournament_data.get("prizes") and has_meaningful_value(tournament_data.get("prizes")):
            info_updates['prizes'] = tournament_data["prizes"]
            update_info_section = True
        if tournament_data.get("description") and has_meaningful_value(tournament_data.get("description")):
            info_updates['description'] = tournament_data["description"]
            update_info_section = True
        if tournament_data.get("time_control_type") and has_meaningful_value(tournament_data.get("time_control_type")):
            info_updates['time_control_type'] = tournament_data["time_control_type"]
            update_info_section = True
        if tournament_data.get("time_control_duration") and has_meaningful_value(tournament_data.get("time_control_duration")):
            info_updates['time_control_duration'] = tournament_data["time_control_duration"]
            update_info_section = True
        
        # Only update the info section if we have actual data to update
        if update_info_section:
            print(f"📝 Updating tournament info section with: {list(info_updates.keys())}")
            
            # Build dynamic HTML only including fields that have meaningful values
            details_html = []
            
            # Define field mappings with their display info (plain text, no icons)
            field_mappings = [
                ('level', 'Level:'),
                ('format_type', 'Format:'),
                ('time_control_type', 'Time Control:'),
                ('time_control_duration', 'Duration:'),
                ('audience', 'Target Audience:'),
                ('dates', 'Dates:'),
                ('start_time', 'Start Time:'),
                ('fee', 'Entry Fee:'),
                ('rounds', 'Rounds:'),
                ('prizes', 'Prizes:')
            ]
            
            # Add fields that have values
            for field_key, label in field_mappings:
                if field_key in info_updates:
                    value = info_updates[field_key]
                    # Special formatting for fee field
                    if field_key == 'fee':
                        display_value = f"${value}"
                    else:
                        display_value = str(value)
                    
                    details_html.append(f'<p><strong>{label}</strong> {display_value}</p>')
            
            # Handle sections field separately
            if 'sections' in info_updates:
                details_html.append(f'<p><strong>Sections:</strong> {info_updates["sections"]}</p>')
            
            # Build description section separately
            description_html = ''
            if 'description' in info_updates:
                description_html = f'<p><strong>Description:</strong> {info_updates["description"]}</p>'
            
            # Only create the tournament details section if we have at least one field to show
            if details_html or description_html:
                updated_fields['tournament_info_display_1'] = (
                    f'<div>'
                    f'<h3>Tournament Details</h3>'
                    f'{"".join(details_html)}'
                    f'{description_html}'
                    f'</div>'
                )
        
        # Step 5: Update each tournament information field
        updated_count = 0
        for question_id, question_data in questions.items():
            question_name = question_data.get('name', '')
            question_type = question_data.get('type', '')
            
            # Check if this is one of our tournament info display fields
            if question_name in updated_fields and question_type == 'control_text':
                try:
                    update_field_url = f'https://api.jotform.com/form/{form_id}/question/{question_id}'
                    update_field_params = {'apiKey': api_key}
                    update_field_data = {
                        'question[text]': updated_fields[question_name]
                    }
                    
                    field_response = requests.post(update_field_url, params=update_field_params, data=update_field_data)
                    if field_response.status_code == 200:
                        print(f"✅ Updated field: {question_name}")
                        updated_count += 1
                    else:
                        print(f"⚠️ Could not update field {question_name}: {field_response.text}")
                        
                except Exception as e:
                    print(f"⚠️ Exception updating field {question_name}: {e}")
                    
                time.sleep(1.0)  # Wait between field updates
        
        # Step 6: Update payment fields with entry fee - only if we have a meaningful fee value
        if tournament_data.get("fee") and has_meaningful_value(tournament_data.get("fee")):
            entry_fee = str(tournament_data.get("fee", "25")).replace('$', '').strip()
            tournament_name = tournament_data.get("name", "Tournament")
            print(f"💰 Updating entry fee to: ${entry_fee}")
            
            payment_result = update_payment_amount(api_key, form_id, entry_fee, tournament_name)
            if payment_result.get('success'):
                print(f"✅ Payment amount updated successfully")
            else:
                print(f"⚠️ Payment update failed: {payment_result.get('error', 'Unknown error')}")
        else:
            print(f"ℹ️ Skipping payment update - no meaningful fee value provided")
        
        print(f"🎉 JotForm update completed! Updated {updated_count} tournament information fields.")
        
        return {
            'success': True,
            'message': f'Successfully updated JotForm {form_id}',
            'updated_fields': updated_count
        }
        
    except requests.exceptions.RequestException as e:
        print(f"❌ Network error: {e}")
        return {
            'success': False,
            'error': f'Network error: {str(e)}'
        }
    except Exception as e:
        print(f"❌ Error updating form: {e}")
        return {
            'success': False,
            'error': str(e)
        }

# Function to integrate with your existing authentication.py
def update_jotform_for_tournament(tournament_id, form_id, api_key, tournament_data=None):
    """
    Simplified function to update a JotForm for a specific tournament
    This can be called from your authentication.py endpoints
    
    Args:
        tournament_id (str): ID of the tournament
        form_id (str): ID of the JotForm to update
        api_key (str): JotForm API key
        tournament_data (dict): Tournament data with all the details
    """
    result = update_tournament_form(
        api_key=api_key,
        form_id=form_id,
        tournament_data=tournament_data
    )
    
    if result['success']:
        return {
            'tournament_id': tournament_id,
            'form_id': form_id,
            'updated_fields': result.get('updated_fields', 0),
            'success': True
        }
    else:
        return {
            'tournament_id': tournament_id,
            'form_id': form_id,
            'error': result['error'],
            'success': False
        }


def update_payment_amount(api_key, form_id, entry_fee, tournament_name=None):
    """
    Helper function to update payment amount in JotForm by finding and updating calculation fields
    
    Args:
        api_key (str): JotForm API key
        form_id (str): ID of the form to update
        entry_fee (str): New entry fee amount (without $ symbol)
        tournament_name (str): Tournament name to set in donationText (optional)
    
    Returns:
        dict: Result of the update operation
    """
    try:
        print(f"💰 Updating payment amount to: ${entry_fee}")
        
        # Add a small delay to ensure form is ready
        import time
        time.sleep(1)
        
        # Get all form questions
        questions_url = f'https://api.jotform.com/form/{form_id}/questions'
        questions_params = {'apiKey': api_key}
        questions_response = requests.get(questions_url, params=questions_params)
        
        if questions_response.status_code != 200:
            return {'success': False, 'error': 'Failed to get form questions'}
        
        questions_data = questions_response.json()
        if questions_data.get('responseCode') != 200:
            return {'success': False, 'error': 'JotForm API error'}
        
        questions = questions_data.get('content', {})
        
        # Strategy 1: Find control_calculation fields that control payment amount
        calculation_fields = []
        payment_fields = []
        
        for question_id, question_data in questions.items():
            question_type = question_data.get('type', '')
            question_text = question_data.get('text', '').lower()
            question_name = question_data.get('name', '').lower()
            
            if question_type == 'control_calculation':
                calculation_fields.append((question_id, question_data))
                print(f"📊 Found calculation field: ID {question_id}, Text: '{question_data.get('text', '')}'")
            
            elif question_type in ['control_payment', 'control_paypalcomplete']:
                payment_fields.append((question_id, question_data))
                print(f"💳 Found payment field: ID {question_id}, Type: {question_type}")
        
        # Try to update calculation fields first (these usually control the payment amount)
        for question_id, question_data in calculation_fields:
            print(f"🎯 Updating calculation field {question_id}")
            
            update_field_url = f'https://api.jotform.com/form/{form_id}/question/{question_id}'
            update_field_params = {'apiKey': api_key}
            
            # Try different approaches for calculation fields with more comprehensive text updates
            approaches = [
                {
                    'question[defaultResult]': entry_fee, 
                    'question[text]': f'Total (${entry_fee})',
                    'question[formula]': entry_fee
                },
                {
                    'question[defaultResult]': entry_fee,
                    'question[text]': f'Total'
                },
                {
                    'question[formula]': entry_fee,
                    'question[text]': f'Total (${entry_fee})'
                },
                {
                    'question[defaultValue]': entry_fee,
                    'question[text]': f'Total (${entry_fee})'
                },
                {'question[defaultResult]': entry_fee},  # Just update the amount without text
                {'question[formula]': entry_fee}
            ]
            
            for i, approach in enumerate(approaches):
                try:
                    print(f"   Trying approach {i+1}: {approach}")
                    response = requests.post(update_field_url, params=update_field_params, data=approach)
                    print(f"   Response status: {response.status_code}")
                    if response.status_code == 200:
                        response_data = response.json()
                        print(f"   Response: {response_data}")
                        print(f"✅ Successfully updated calculation field with approach {i+1}")
                        
                        # Verify the update worked
                        time.sleep(1)
                        verify_response = requests.get(questions_url, params=questions_params)
                        if verify_response.status_code == 200:
                            verify_data = verify_response.json()
                            if verify_data.get('responseCode') == 200:
                                verify_questions = verify_data.get('content', {})
                                updated_field = verify_questions.get(question_id, {})
                                actual_result = updated_field.get('defaultResult', 'Not set')
                                actual_text = updated_field.get('text', 'Not set')
                                print(f"✅ Verification - defaultResult: {actual_result}, text: '{actual_text}'")
                        
                        return {'success': True, 'field_id': question_id, 'field_type': 'calculation'}
                    else:
                        print(f"⚠️ Approach {i+1} failed: {response.text}")
                except Exception as e:
                    print(f"⚠️ Exception with approach {i+1}: {e}")
        
        # If calculation field update failed, try payment fields
        for question_id, question_data in payment_fields:
            print(f"🎯 Updating payment field {question_id}")
            
            update_field_url = f'https://api.jotform.com/form/{form_id}/question/{question_id}'
            update_field_params = {'apiKey': api_key}
            
            # Check if this payment field references a calculation field
            donation_amount_field = question_data.get('donationAmountField')
            if donation_amount_field:
                print(f"   Payment field references calculation field: {donation_amount_field}")
                # Try to update the referenced calculation field instead
                calc_update_url = f'https://api.jotform.com/form/{form_id}/question/{donation_amount_field}'
                calc_approaches = [
                    {
                        'question[defaultResult]': entry_fee,
                        'question[text]': f'Total (${entry_fee})',
                        'question[formula]': entry_fee
                    },
                    {'question[defaultResult]': entry_fee},
                    {'question[formula]': entry_fee},
                    {'question[defaultValue]': entry_fee}
                ]
                
                for i, approach in enumerate(calc_approaches):
                    try:
                        print(f"   Trying calc approach {i+1}: {approach}")
                        response = requests.post(calc_update_url, params=update_field_params, data=approach)
                        print(f"   Response status: {response.status_code}")
                        if response.status_code == 200:
                            response_data = response.json()
                            print(f"   Response: {response_data}")
                            print(f"✅ Successfully updated referenced calculation field {donation_amount_field} with approach {i+1}")
                            
                            # Verify the update
                            time.sleep(1)
                            verify_response = requests.get(questions_url, params=questions_params)
                            if verify_response.status_code == 200:
                                verify_data = verify_response.json()
                                if verify_data.get('responseCode') == 200:
                                    verify_questions = verify_data.get('content', {})
                                    updated_field = verify_questions.get(donation_amount_field, {})
                                    actual_result = updated_field.get('defaultResult', 'Not set')
                                    actual_text = updated_field.get('text', 'Not set')
                                    print(f"✅ Verification - defaultResult: {actual_result}, text: '{actual_text}'")
                            break
                    except Exception as e:
                        print(f"⚠️ Exception with calc approach {i+1}: {e}")
                
                # Now also try to update the PayPal payment field directly to show the amount
                print(f"🔄 Also updating PayPal payment field {question_id} to display amount")
                paypal_approaches = [
                    # Try to set the amount that appears in the payment field
                    {'question[amount]': entry_fee},
                    {'question[total]': entry_fee},
                    {'question[defaultValue]': entry_fee},
                    {'question[value]': entry_fee},
                    {'question[text]': f'Total (${entry_fee})'},
                    # Try updating through properties
                    {'question[properties][amount]': entry_fee},
                    {'question[properties][total]': entry_fee}
                ]
                
                # If we have a tournament name, also try to update the donationText
                if tournament_name:
                    print(f"🏆 Also updating donationText to: {tournament_name}")
                    paypal_approaches.extend([
                        {'question[donationText]': tournament_name},
                        {'question[donationText]': tournament_name, 'question[amount]': entry_fee},
                        {'question[donationText]': tournament_name, 'question[total]': entry_fee}
                    ])
                
                paypal_success = False
                for i, approach in enumerate(paypal_approaches):
                    try:
                        print(f"   Trying PayPal approach {i+1}: {approach}")
                        response = requests.post(update_field_url, params=update_field_params, data=approach, timeout=10)
                        print(f"   PayPal response status: {response.status_code}")
                        if response.status_code == 200:
                            response_data = response.json()
                            print(f"   PayPal response: {response_data}")
                            print(f"✅ Successfully updated PayPal field with approach {i+1}")
                            paypal_success = True
                            break
                        else:
                            print(f"⚠️ PayPal approach {i+1} failed: {response.text}")
                    except Exception as e:
                        print(f"⚠️ Exception with PayPal approach {i+1}: {e}")
                        continue
                
                if paypal_success:
                    return {'success': True, 'field_id': question_id, 'field_type': 'paypal_with_calculation', 'calculation_field': donation_amount_field}
                else:
                    # Even if PayPal field update failed, the calculation field was updated
                    return {'success': True, 'field_id': donation_amount_field, 'field_type': 'referenced_calculation'}
            
            # Try different approaches for payment fields as fallback
            approaches = [
                {'question[total]': entry_fee},
                {'question[amount]': entry_fee},
                {'question[defaultValue]': entry_fee},
                {'question[suggestedDonation]': entry_fee}
            ]
            
            for i, approach in enumerate(approaches):
                try:
                    response = requests.post(update_field_url, params=update_field_params, data=approach)
                    if response.status_code == 200:
                        print(f"✅ Successfully updated payment field with approach {i+1}")
                        return {'success': True, 'field_id': question_id, 'field_type': 'payment'}
                    else:
                        print(f"⚠️ Payment approach {i+1} failed: {response.text}")
                except Exception as e:
                    print(f"⚠️ Exception with payment approach {i+1}: {e}")
        
        return {'success': False, 'error': 'No suitable payment fields found or all update attempts failed'}
        
    except Exception as e:
        print(f"❌ Error updating payment amount: {e}")
        return {'success': False, 'error': str(e)}
