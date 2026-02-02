import os
import json
import zipfile

def getValue(key, type_):
    """
    Retrieves a value from the iExec protected data.
    In TEE, the dataset is available at IEXEC_IN directory.
    """
    iexec_in = os.environ.get('IEXEC_IN', '/iexec_in')
    dataset_filename = os.environ.get('IEXEC_DATASET_FILENAME', 'dataset')
    
    # Path to the dataset file
    dataset_path = os.path.join(iexec_in, dataset_filename)

    # If running locally/mocked
    if not os.path.exists(dataset_path):
        # Fallback for local testing if a mock file exists
        mock_path = os.path.join(os.getcwd(), 'mock', 'protectedData', 'default')
        if os.path.exists(mock_path):
             # For this specific project structure, let's assume the mock is just the json content
            try:
                with open(mock_path, 'r') as f:
                     data = json.load(f)
                     return data.get(key)
            except:
                pass
        return None

    try:
        # The dataset from dataprotector is usually a zip file containing the actual data
        # or the file itself if not zipped (but dataprotector v2 usually zips).
        
        # Check if it's a zip
        if zipfile.is_zipfile(dataset_path):
            with zipfile.ZipFile(dataset_path, 'r') as zip_ref:
                # We expect the key to be a file inside, or a json file named 'data.json' or similar
                # Dataprotector often puts everything in a structure. 
                # For simplicity in this demo, let's assume the file we want is named 'data.json' 
                # or we look for a file with the name of the key.
                
                file_list = zip_ref.namelist()
                
                # Case 1: The key corresponds to a filename
                if key in file_list:
                    with zip_ref.open(key) as f:
                        return f.read().decode('utf-8')
                
                # Case 2: There is a central JSON file (common in some versions)
                for potential_json in ['data.json', 'dataset.json', 'protected-data.json']:
                    if potential_json in file_list:
                        with zip_ref.open(potential_json) as f:
                            data = json.load(f)
                            return data.get(key)
                            
        # If not a zip, maybe it's a direct JSON file
        with open(dataset_path, 'r') as f:
            try:
                data = json.load(f)
                return data.get(key)
            except json.JSONDecodeError:
                # Maybe it is the raw value?
                f.seek(0)
                return f.read()

    except Exception as e:
        print(f"Error reading protected data: {e}")
        return None
